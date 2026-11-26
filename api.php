<?php
declare(strict_types=1);

// HTTP and session configuration
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$isHttps = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $isHttps,
    'httponly' => true,
    'samesite' => 'Strict',
]);
session_start();

// Response, request, and database helpers
function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function requestData(): array
{
    $data = json_decode(file_get_contents('php://input'), true);
    if (!is_array($data)) {
        respond(['error' => 'Send a valid JSON request.'], 400);
    }
    return $data;
}

function database(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $host = getenv('CAMPUSFIND_DB_HOST') ?: '127.0.0.1';
    $name = getenv('CAMPUSFIND_DB_NAME') ?: 'campusfind';
    $user = getenv('CAMPUSFIND_DB_USER') ?: 'root';
    $password = getenv('CAMPUSFIND_DB_PASSWORD') ?: '';
    $pdo = new PDO(
        "mysql:host={$host};dbname={$name};charset=utf8mb4",
        $user,
        $password,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );
    return $pdo;
}

function currentUser(PDO $pdo): ?array
{
    if (empty($_SESSION['user_id'])) {
        return null;
    }
    $statement = $pdo->prepare(
        'SELECT id, name, detail, email, phone, program, role, staff_type AS staffType, is_suspended AS suspended
         FROM users WHERE id = ?'
    );
    $statement->execute([$_SESSION['user_id']]);
    $user = $statement->fetch();
    if (!$user || (bool)$user['suspended']) {
        $_SESSION = [];
        session_regenerate_id(true);
        return null;
    }
    $user['suspended'] = (bool)$user['suspended'];
    return $user;
}

function requireUser(PDO $pdo): array
{
    $user = currentUser($pdo);
    if (!$user) {
        respond(['error' => 'Sign in to continue.'], 401);
    }
    return $user;
}

function requireAdmin(PDO $pdo): array
{
    $user = requireUser($pdo);
    if ($user['role'] !== 'Admin') {
        respond(['error' => 'Only campus staff can perform this action.'], 403);
    }
    return $user;
}

function requireCsrf(): void
{
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($token) || empty($_SESSION['csrf_token']) ||
        !hash_equals($_SESSION['csrf_token'], $token)) {
        respond(['error' => 'Your session expired. Refresh the page and try again.'], 419);
    }
}

// Public item and bootstrap serialization
function publicItem(array $item, bool $isAdmin): array
{
    $originalSubmission = null;
    if ($isAdmin && !empty($item['original_submission'])) {
        $originalSubmission = json_decode($item['original_submission'], true);
    }
    return [
        'id' => $item['report_id'],
        'type' => $item['type'],
        'category' => $item['category'],
        'name' => $item['name'],
        'colour' => $item['colour'],
        'location' => $item['location'],
        'date' => $item['item_date'],
        'description' => $item['description'],
        'status' => $item['status'],
        'owner' => $item['owner_id'],
        'emoji' => $item['display_icon'],
        'image' => $item['image_mode'] === 'photo' || $isAdmin ? $item['image_data'] : null,
        'imageMode' => $item['image_mode'],
        'published' => (bool)$item['is_published'],
        'publishedAt' => $item['published_at'],
        'takenAt' => $item['taken_at'],
        'originalSubmission' => $originalSubmission,
        'secret' => $isAdmin ? $item['secret'] : '',
        'collection' => $item['collection'],
    ];
}

function loadBootstrap(PDO $pdo, ?array $user): array
{
    $isAdmin = $user && $user['role'] === 'Admin';
    $statement = $pdo->prepare(
        'SELECT report_id, type, category, name, colour, location, item_date, description, status,
                owner_id, image_data, secret, collection, original_submission, is_published,
                image_mode, display_icon, published_at, taken_at
         FROM items
         WHERE (? = 1 OR is_published = 1 OR owner_id = ?)
         ORDER BY created_at DESC, id DESC'
    );
    $statement->execute([$isAdmin ? 1 : 0, $user['id'] ?? '']);
    $items = $statement->fetchAll();
    $items = array_map(fn(array $item): array => publicItem($item, (bool)$isAdmin), $items);
    $categorySummary = $pdo->query(
        "SELECT i.type, i.category, COUNT(*) AS reportCount
         FROM items i
         JOIN users u ON u.id = i.owner_id
         WHERE i.is_published = 1 AND u.role = 'Student'
         GROUP BY i.type, i.category
         ORDER BY i.type, reportCount DESC, i.category"
    )->fetchAll();
    $categorySummary = array_map(static fn(array $row): array => [
        'type' => $row['type'],
        'category' => $row['category'],
        'count' => (int)$row['reportCount'],
    ], $categorySummary);
    $claims = [];
    $users = [];
    $suspendedUsers = [];
    if ($user) {
        $statement = $pdo->prepare(
            'SELECT c.claim_ref, i.report_id AS item_ref, c.user_id, c.status, c.verification,
                    c.admin_note, c.created_at, c.resolved_at
             FROM claims c JOIN items i ON i.id = c.item_id
             WHERE (? = 1 OR c.user_id = ?)
             ORDER BY c.created_at DESC, c.id DESC'
        );
        $statement->execute([$isAdmin ? 1 : 0, $user['id']]);
        foreach ($statement->fetchAll() as $claim) {
            $claims[] = [
                'id' => $claim['claim_ref'],
                'itemId' => $claim['item_ref'],
                'userId' => $claim['user_id'],
                'status' => $claim['status'],
                'verification' => $isAdmin ? $claim['verification'] : '',
                'adminNote' => $claim['admin_note'],
                'createdAt' => $claim['created_at'],
                'resolvedAt' => $claim['resolved_at'],
            ];
        }
    }
    if ($isAdmin) {
        $users = $pdo->query(
            'SELECT id, name, detail, email, phone, program, role, staff_type AS staffType, is_suspended AS suspended
             FROM users ORDER BY name'
        )->fetchAll();
        foreach ($users as &$record) {
            $record['suspended'] = (bool)$record['suspended'];
            if ($record['suspended']) {
                $suspendedUsers[] = $record['id'];
            }
        }
        unset($record);
    } elseif ($user) {
        $users = [$user];
    }
    return [
        'user' => $user,
        'items' => $items,
        'categorySummary' => $categorySummary,
        'claims' => $claims,
        'users' => $users,
        'suspendedUsers' => $suspendedUsers,
        'csrfToken' => $_SESSION['csrf_token'],
    ];
}

// Match detection
function potentialMatches(PDO $pdo, ?string $ownerId): array
{
    $query = $pdo->prepare(
        "SELECT lost.report_id AS lostId, lost.name AS lostName, lost.owner_id AS lostOwnerId,
                found.report_id AS foundId, found.name AS foundName,
                found.owner_id AS foundOwnerId,
                found.location, DATE(COALESCE(found.published_at, found.created_at)) AS date
         FROM items lost
         JOIN items found
           ON found.type = 'Found'
          AND found.category = lost.category
          AND found.location = lost.location
          AND found.owner_id <> lost.owner_id
          AND found.is_published = 1
          AND found.status NOT IN ('Returned', 'Recovered')
         WHERE lost.type = 'Lost'
           AND lost.is_published = 1
           AND lost.status = 'Open'" . ($ownerId === null ? '' : ' AND (lost.owner_id = ? OR found.owner_id = ?)')
    );
    $query->execute($ownerId === null ? [] : [$ownerId, $ownerId]);
    $matches = [];
    foreach ($query->fetchAll() as $candidate) {
        $words = array_filter(
            preg_split('/\W+/', strtolower($candidate['lostName'])) ?: [],
            static fn(string $word): bool => strlen($word) > 3
        );
        foreach ($words as $word) {
            if (stripos($candidate['foundName'], $word) !== false) {
                $matches[] = [
                    'lostId' => $candidate['lostId'],
                    'lostName' => $candidate['lostName'],
                    'foundId' => $candidate['foundId'],
                    'foundName' => $candidate['foundName'],
                    'location' => $candidate['location'],
                    'date' => $candidate['date'],
                    'isFoundOwner' => $ownerId !== null && $candidate['foundOwnerId'] === $ownerId,
                ];
                break;
            }
        }
    }
    return $matches;
}

// API request routing
try {
    $pdo = database();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $action = $_GET['action'] ?? '';

    if ($method === 'GET' && $action === 'bootstrap') {
        $user = currentUser($pdo);
        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        respond(loadBootstrap($pdo, $user));
    }

    if ($method === 'GET' && $action === 'listing-statuses') {
        $statuses = $pdo->query(
            'SELECT report_id AS id, status, is_published AS published
             FROM items WHERE is_published = 1'
        )->fetchAll();
        respond(['statuses' => $statuses]);
    }

    if ($method === 'GET' && $action === 'admin-review-queue') {
        requireAdmin($pdo);
        $reports = $pdo->query(
            "SELECT report_id, type, name, created_at
             FROM items WHERE is_published = 0
             ORDER BY created_at DESC, id DESC"
        )->fetchAll();
        $reports = array_map(static fn(array $report): array => [
            'id' => $report['report_id'],
            'type' => $report['type'],
            'name' => $report['name'],
            'date' => substr($report['created_at'], 0, 10),
        ], $reports);
        $claims = $pdo->query(
            "SELECT c.claim_ref AS id, i.report_id AS itemId, i.name AS itemName,
                    u.name AS claimantName, c.created_at AS date
             FROM claims c
             JOIN items i ON i.id = c.item_id
             JOIN users u ON u.id = c.user_id
             WHERE c.status = 'Pending'
             ORDER BY c.created_at DESC, c.id DESC"
        )->fetchAll();
        respond(['reports' => $reports, 'claims' => $claims, 'matches' => potentialMatches($pdo, null)]);
    }

    if ($method === 'GET' && $action === 'student-notification-queue') {
        $user = requireUser($pdo);
        if ($user['role'] !== 'Student') {
            respond(['error' => 'Only student accounts can view their report notifications.'], 403);
        }
        $statement = $pdo->prepare(
            "SELECT report_id AS id, type, name, status, collection,
                   is_published AS published,
                    published_at AS publishedAt, taken_at AS takenAt
             FROM items
            WHERE owner_id = ?
             ORDER BY published_at DESC, id DESC"
        );
        $statement->execute([$user['id']]);
        $reports = $statement->fetchAll();
        $claimNotifications = [];
        $statement = $pdo->prepare(
            "SELECT c.claim_ref AS claimId, c.status, c.created_at, c.resolved_at,
                    i.report_id AS reportId, i.name AS reportName, i.type AS reportType, i.status AS foundStatus,
                    i.report_id AS foundId, i.name AS foundName
             FROM claims c
             JOIN items i ON i.id = c.item_id
             WHERE i.owner_id = ? AND i.type = 'Found' AND i.is_published = 1
             ORDER BY c.created_at DESC, c.id DESC"
        );
        $statement->execute([$user['id']]);
        foreach ($statement->fetchAll() as $claim) {
            $claimNotifications[] = [
                'claimId' => $claim['claimId'],
                'reportId' => $claim['reportId'],
                'reportName' => $claim['reportName'],
                'reportType' => $claim['reportType'],
                'foundId' => $claim['foundId'],
                'foundName' => $claim['foundName'],
                'foundStatus' => $claim['foundStatus'],
                'status' => $claim['status'],
                'date' => $claim['resolved_at'] ?: $claim['created_at'],
            ];
        }
        $statement = $pdo->prepare(
            "SELECT report_id, name, category, location
             FROM items
             WHERE owner_id = ? AND type = 'Lost' AND is_published = 1 AND status = 'Open'"
        );
        $statement->execute([$user['id']]);
        $lostReports = $statement->fetchAll();
        if ($lostReports) {
            $statement = $pdo->prepare(
                "SELECT c.claim_ref AS claimId, c.status, c.created_at, c.resolved_at,
                        i.report_id AS foundId, i.name AS foundName, i.status AS foundStatus,
                        i.category, i.location
                 FROM claims c
                 JOIN items i ON i.id = c.item_id
                 WHERE i.owner_id <> ?
                   AND i.type = 'Found' AND i.is_published = 1
                   AND c.status IN ('Pending', 'Approved')
                 ORDER BY c.created_at DESC, c.id DESC"
            );
            $statement->execute([$user['id']]);
            $foundClaims = $statement->fetchAll();
            foreach ($lostReports as $lost) {
                $words = array_filter(preg_split('/\W+/', strtolower($lost['name'])) ?: [], static fn(string $word): bool => strlen($word) > 3);
                foreach ($foundClaims as $claim) {
                    if ($lost['category'] !== $claim['category'] || $lost['location'] !== $claim['location']) {
                        continue;
                    }
                    $matchesName = false;
                    foreach ($words as $word) {
                        if (stripos($claim['foundName'], $word) !== false) {
                            $matchesName = true;
                            break;
                        }
                    }
                    if (!$matchesName) {
                        continue;
                    }
                    $claimNotifications[] = [
                        'claimId' => $claim['claimId'],
                        'reportId' => $lost['report_id'],
                        'reportName' => $lost['name'],
                        'reportType' => 'Lost',
                        'foundId' => $claim['foundId'],
                        'foundName' => $claim['foundName'],
                        'foundStatus' => $claim['foundStatus'],
                        'status' => $claim['status'],
                        'date' => $claim['resolved_at'] ?: $claim['created_at'],
                    ];
                }
            }
        }
        respond([
            'reports' => $reports,
            'claims' => $claimNotifications,
            'matches' => potentialMatches($pdo, $user['id']),
        ]);
    }

    if ($method !== 'POST') {
        respond(['error' => 'Unsupported request.'], 405);
    }
    requireCsrf();
    $data = requestData();

    if ($action === 'login') {
        $identity = strtolower(trim((string)($data['identity'] ?? '')));
        $role = ($data['role'] ?? '') === 'Admin' ? 'Admin' : 'Student';
        $statement = $pdo->prepare(
            'SELECT id, password_hash, is_suspended FROM users
             WHERE (LOWER(email) = ? OR LOWER(detail) = ?) AND role = ?'
        );
        $statement->execute([$identity, $identity, $role]);
        $account = $statement->fetch();
        if (!$account || !password_verify((string)($data['password'] ?? ''), $account['password_hash'])) {
            respond(['error' => 'Email/registration number or password is incorrect.'], 401);
        }
        if ((bool)$account['is_suspended']) {
            respond(['error' => 'This account is suspended. Contact campus staff for access.'], 403);
        }
        session_regenerate_id(true);
        $_SESSION['user_id'] = $account['id'];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        respond(loadBootstrap($pdo, currentUser($pdo)));
    }

    if ($action === 'register') {
        $name = trim((string)($data['name'] ?? ''));
        $detail = strtoupper(trim((string)($data['detail'] ?? '')));
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $phone = trim((string)($data['phone'] ?? ''));
        $program = trim((string)($data['program'] ?? ''));
        $password = (string)($data['password'] ?? '');
        if ($name === '' || strlen($name) > 120 || strlen($detail) > 120 ||
            !preg_match('/^\d{2}\/U\/\d+(?:\/[A-Z]+)?$/i', $detail) ||
            !filter_var($email, FILTER_VALIDATE_EMAIL) || !str_ends_with($email, '@mubs.ac.ug') ||
            !preg_match('/^\d+$/', strstr($email, '@', true)) ||
            !preg_match('/^\d{2}\/U\/(\d+)(?:\/[A-Z]+)?$/i', $detail, $match) ||
            !str_starts_with(strstr($email, '@', true), substr($detail, 0, 2)) ||
            !str_ends_with(strstr($email, '@', true), $match[1]) ||
            strlen($password) < 6 || strlen($password) > 200) {
            respond(['error' => 'Enter valid MUBS student details and a password of at least 6 characters.'], 422);
        }
        try {
            $id = sprintf(
                '%08x-%04x-4%03x-%04x-%012x',
                random_int(0, 0xffffffff), random_int(0, 0xffff),
                random_int(0, 0xfff), random_int(0, 0x3fff) | 0x8000,
                random_int(0, 0xffffffffffff)
            );
            $statement = $pdo->prepare(
                'INSERT INTO users (id, name, detail, email, phone, program, password_hash)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            $statement->execute([$id, $name, $detail, $email, $phone, $program, password_hash($password, PASSWORD_DEFAULT)]);
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') {
                respond(['error' => 'An account already uses that email or registration number.'], 409);
            }
            throw $error;
        }
        session_regenerate_id(true);
        $_SESSION['user_id'] = $id;
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        respond(loadBootstrap($pdo, currentUser($pdo)), 201);
    }

    if ($action === 'logout') {
        $_SESSION = [];
        session_regenerate_id(true);
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        respond(['ok' => true, 'csrfToken' => $_SESSION['csrf_token']]);
    }

    $user = requireUser($pdo);

    if ($action === 'report') {
        $type = ($data['type'] ?? '') === 'Found' ? 'Found' : 'Lost';
        $category = trim((string)($data['category'] ?? ''));
        $name = trim((string)($data['name'] ?? ''));
        $colour = trim((string)($data['colour'] ?? ''));
        $location = trim((string)($data['location'] ?? ''));
        $date = (string)($data['date'] ?? '');
        $description = trim((string)($data['description'] ?? ''));
        $secret = trim((string)($data['secret'] ?? ''));
        $collection = trim((string)($data['collection'] ?? ''));
        $image = $data['image'] ?? null;
        $today = date('Y-m-d');
        $allowedCategories = ['Phone', 'Laptop', 'ID Card', 'Wallet', 'Keys', 'Bag', 'Books & Stationery', 'Other'];
        if (!in_array($category, $allowedCategories, true) || $name === '' || strlen($name) > 160 ||
            $colour === '' || strlen($colour) > 100 || $location === '' || strlen($location) > 190 ||
            !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || $date > $today ||
            $description === '' || strlen($description) > 5000 ||
            ($image !== null && (!is_string($image) || strlen($image) > 2800000 ||
              !preg_match('/^data:image\/(?:jpeg|png|gif|webp);base64,[A-Za-z0-9+\/=]+$/', $image)))) {
            respond(['error' => 'Check the item details, date, and photo (maximum 2 MB).'], 422);
        }
        // The final public ID can use the auto-increment ID only after insertion.
        $temporaryReportId = 'TMP-' . strtoupper(bin2hex(random_bytes(8)));
        $originalSubmission = json_encode([
            'type' => $type,
            'category' => $category,
            'name' => $name,
            'colour' => $colour,
            'location' => $location,
            'date' => $date,
            'description' => $description,
            'secret' => $secret,
            'collection' => $collection,
            'image' => $image,
            'submittedBy' => $user['id'],
            'submittedAt' => date('Y-m-d H:i:s'),
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($originalSubmission === false) {
            respond(['error' => 'The original report could not be saved. Please try again.'], 500);
        }
        $statement = $pdo->prepare(
            'INSERT INTO items (report_id, type, category, name, colour, location, item_date, description, status,
                                owner_id, image_data, secret, collection, original_submission, is_published)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)'
        );
        $pdo->beginTransaction();
        try {
            $statement->execute([
                $temporaryReportId, $type, $category, $name, $colour, $location, $date, $description,
                'Pending Review', $user['id'], $image, $secret, $collection ?: null, $originalSubmission,
            ]);
            $itemId = $pdo->lastInsertId();
            $reportId = ($type === 'Found' ? 'FR-' : 'LR-') . $itemId;
            $pdo->prepare('UPDATE items SET report_id = ? WHERE id = ?')->execute([$reportId, $itemId]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }
        respond(loadBootstrap($pdo, currentUser($pdo)), 201);
    }

    if ($action === 'moderate-item') {
        requireAdmin($pdo);
        $itemRef = (string)($data['itemId'] ?? '');
        $category = trim((string)($data['category'] ?? ''));
        $name = trim((string)($data['name'] ?? ''));
        $colour = trim((string)($data['colour'] ?? ''));
        $location = trim((string)($data['location'] ?? ''));
        $date = (string)($data['date'] ?? '');
        $description = trim((string)($data['description'] ?? ''));
        $secret = trim((string)($data['secret'] ?? ''));
        $collection = trim((string)($data['collection'] ?? ''));
        $imageMode = (string)($data['imageMode'] ?? '');
        $displayIcon = trim((string)($data['displayIcon'] ?? ''));
        $publish = ($data['publish'] ?? false) === true;
        $today = date('Y-m-d');
        $allowedCategories = ['Phone', 'Laptop', 'ID Card', 'Wallet', 'Keys', 'Bag', 'Books & Stationery', 'Other'];
        $allowedIcons = ['📱', '💻', '🪪', '👛', '🔑', '🎒', '📚', '📦', '🔷', '⭐', '●', '◆'];
        if (!in_array($category, $allowedCategories, true) || $name === '' || strlen($name) > 160 ||
            $colour === '' || strlen($colour) > 100 || $location === '' || strlen($location) > 190 ||
            !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || $date > $today ||
            $description === '' || strlen($description) > 5000 ||
            !in_array($imageMode, ['photo', 'icon'], true) ||
            ($imageMode === 'icon' && !in_array($displayIcon, $allowedIcons, true)) ||
            strlen($secret) > 5000 || strlen($collection) > 190) {
            respond(['error' => 'Check the edited item details and image or icon choice.'], 422);
        }
        $pdo->beginTransaction();
        $statement = $pdo->prepare('SELECT type, status, image_data, is_published FROM items WHERE report_id = ? FOR UPDATE');
        $statement->execute([$itemRef]);
        $item = $statement->fetch();
        if (!$item) {
            $pdo->rollBack();
            respond(['error' => 'This report was not found.'], 404);
        }
        if ($publish && $collection === '') {
            $pdo->rollBack();
            $message = $item['type'] === 'Found'
                ? 'Add a safe collection point before publishing a found item.'
                : 'Add a student pickup point before publishing a lost report.';
            respond(['error' => $message], 422);
        }
        if ($publish && $imageMode === 'photo' && empty($item['image_data'])) {
            $pdo->rollBack();
            respond(['error' => 'No photo is available. Choose an icon or symbol before publishing.'], 422);
        }
        $status = $item['status'];
        if ($publish && $status === 'Pending Review') {
            $status = $item['type'] === 'Found' ? 'Available' : 'Open';
        }
        $statement = $pdo->prepare(
            'UPDATE items
             SET category = ?, name = ?, colour = ?, location = ?, item_date = ?, description = ?,
                 secret = ?, collection = ?, image_mode = ?, display_icon = ?, status = ?,
                 published_at = IF(? = 1 AND is_published = 0, CURRENT_TIMESTAMP, published_at),
                 is_published = ?
             WHERE report_id = ?'
        );
        $statement->execute([
            $category, $name, $colour, $location, $date, $description, $secret,
            $collection ?: null, $imageMode, $imageMode === 'icon' ? $displayIcon : null,
            $status, $publish ? 1 : 0, $publish ? 1 : 0, $itemRef,
        ]);
        $pdo->commit();
        respond(loadBootstrap($pdo, currentUser($pdo)));
    }

    if ($action === 'claim') {
        $itemRef = (string)($data['itemId'] ?? '');
        $verification = trim((string)($data['verification'] ?? ''));
        if (strlen($verification) < 5 || strlen($verification) > 300) {
            respond(['error' => 'Enter an ownership detail between 5 and 300 characters.'], 422);
        }
        // The final public ID can use the auto-increment ID only after insertion.
        $temporaryClaimRef = 'TMP-' . strtoupper(bin2hex(random_bytes(8)));
        $pdo->beginTransaction();
        $statement = $pdo->prepare('SELECT id, type, status, owner_id, is_published FROM items WHERE report_id = ? FOR UPDATE');
        $statement->execute([$itemRef]);
        $item = $statement->fetch();
        if (!$item || !(bool)$item['is_published'] || $item['type'] !== 'Found' ||
            $item['status'] !== 'Available' || $item['owner_id'] === $user['id']) {
            $pdo->rollBack();
            respond(['error' => 'This item cannot be claimed.'], 409);
        }
        $statement = $pdo->prepare(
            'INSERT INTO claims (claim_ref, item_id, user_id, verification, created_at)
             VALUES (?, ?, ?, ?, CURDATE())'
        );
        try {
            $statement->execute([$temporaryClaimRef, $item['id'], $user['id'], $verification]);
            $claimId = $pdo->lastInsertId();
            $claimRef = 'CLM-' . $claimId;
            $pdo->prepare('UPDATE claims SET claim_ref = ? WHERE id = ?')->execute([$claimRef, $claimId]);
        } catch (PDOException $error) {
            $pdo->rollBack();
            if ($error->getCode() === '23000') {
                respond(['error' => 'You have already submitted a claim for this item.'], 409);
            }
            throw $error;
        } catch (Throwable $error) {
            $pdo->rollBack();
            throw $error;
        }
        $pdo->prepare("UPDATE items SET status = 'Claim Pending' WHERE id = ?")->execute([$item['id']]);
        $pdo->commit();
        respond(loadBootstrap($pdo, currentUser($pdo)), 201);
    }

    if ($action === 'decide-claim') {
        requireAdmin($pdo);
        $claimRef = (string)($data['claimId'] ?? '');
        $status = ($data['status'] ?? '') === 'Approved' ? 'Approved' : 'Rejected';
        $note = trim((string)($data['adminNote'] ?? ''));
        if (strlen($note) < 5 || strlen($note) > 2000) {
            respond(['error' => 'Add an admin note of at least five characters.'], 422);
        }
        $pdo->beginTransaction();
        $statement = $pdo->prepare(
            "SELECT c.id, c.item_id FROM claims c WHERE c.claim_ref = ? AND c.status = 'Pending' FOR UPDATE"
        );
        $statement->execute([$claimRef]);
        $claim = $statement->fetch();
        if (!$claim) {
            $pdo->rollBack();
            respond(['error' => 'This claim is no longer awaiting review.'], 409);
        }
        $pdo->prepare('UPDATE claims SET status = ?, admin_note = ?, resolved_at = CURDATE() WHERE id = ?')
            ->execute([$status, $note, $claim['id']]);
        $itemStatus = $status === 'Approved' ? 'Returned' : 'Available';
        $pdo->prepare(
            'UPDATE items
             SET taken_at = IF(? = 1 AND status NOT IN (?, ?), CURRENT_TIMESTAMP, taken_at),
                 status = ?
             WHERE id = ?'
        )->execute([
            $status === 'Approved' ? 1 : 0, 'Returned', 'Recovered',
            $itemStatus, $claim['item_id'],
        ]);
        $pdo->commit();
        respond(loadBootstrap($pdo, currentUser($pdo)));
    }

    if ($action === 'update-item') {
        requireAdmin($pdo);
        $status = (string)($data['status'] ?? '');
        $statement = $pdo->prepare('SELECT type FROM items WHERE report_id = ?');
        $statement->execute([(string)($data['itemId'] ?? '')]);
        $item = $statement->fetch();
        $validStatuses = $item && $item['type'] === 'Found'
            ? ['Available', 'Claim Pending', 'Returned']
            : ['Open', 'Recovered'];
        if (!$item || !in_array($status, $validStatuses, true)) {
            respond(['error' => 'Choose a valid status for this listing.'], 422);
        }
        $isTakenStatus = in_array($status, ['Returned', 'Recovered'], true) ? 1 : 0;
        $pdo->prepare(
            'UPDATE items
             SET taken_at = IF(? = 1 AND status NOT IN (?, ?), CURRENT_TIMESTAMP, taken_at),
                 status = ?
             WHERE report_id = ?'
        )->execute([$isTakenStatus, 'Returned', 'Recovered', $status, $data['itemId']]);
        respond(loadBootstrap($pdo, currentUser($pdo)));
    }

    if ($action === 'delete-item') {
        requireAdmin($pdo);
        $statement = $pdo->prepare('DELETE FROM items WHERE report_id = ?');
        $statement->execute([(string)($data['itemId'] ?? '')]);
        if (!$statement->rowCount()) {
            respond(['error' => 'This listing was not found.'], 404);
        }
        respond(loadBootstrap($pdo, currentUser($pdo)));
    }

    if ($action === 'toggle-user') {
        requireAdmin($pdo);
        $userId = (string)($data['userId'] ?? '');
        if ($userId === $user['id']) {
            respond(['error' => 'You cannot suspend your own account.'], 422);
        }
        $statement = $pdo->prepare('UPDATE users SET is_suspended = NOT is_suspended WHERE id = ?');
        $statement->execute([$userId]);
        if (!$statement->rowCount()) {
            respond(['error' => 'This account was not found.'], 404);
        }
        respond(loadBootstrap($pdo, currentUser($pdo)));
    }

    if ($action === 'register-staff') {
        requireAdmin($pdo);
        $name = trim((string)($data['name'] ?? ''));
        $detail = trim((string)($data['detail'] ?? ''));
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $staffType = (string)($data['staffType'] ?? '');
        $password = (string)($data['password'] ?? '');
        if ($name === '' || strlen($name) > 120 || $detail === '' || strlen($detail) > 120 ||
            !filter_var($email, FILTER_VALIDATE_EMAIL) ||
            !preg_match('/@(?:mubs\.ac\.ug|gmail\.com)$/D', $email) ||
            !in_array($staffType, ['Staff', 'Administrator'], true) ||
            strlen($password) < 6 || strlen($password) > 200) {
            respond(['error' => 'Enter valid staff details, use a MUBS or Gmail address, and choose a password of at least 6 characters.'], 422);
        }
        $id = sprintf(
            '%08x-%04x-4%03x-%04x-%012x',
            random_int(0, 0xffffffff), random_int(0, 0xffff),
            random_int(0, 0xfff), random_int(0, 0x3fff) | 0x8000,
            random_int(0, 0xffffffffffff)
        );
        try {
            $statement = $pdo->prepare(
                "INSERT INTO users (id, name, detail, email, role, staff_type, password_hash)
                 VALUES (?, ?, ?, ?, 'Admin', ?, ?)"
            );
            $statement->execute([$id, $name, $detail, $email, $staffType, password_hash($password, PASSWORD_DEFAULT)]);
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') {
                respond(['error' => 'An account already uses that email or staff ID.'], 409);
            }
            throw $error;
        }
        respond(loadBootstrap($pdo, currentUser($pdo)), 201);
    }

    respond(['error' => 'Unknown API action.'], 404);
} catch (PDOException $error) {
    error_log('CampusFind database error: ' . $error->getMessage());
    respond(['error' => 'The database is unavailable. Check your XAMPP MySQL service and database setup.'], 503);
} catch (Throwable $error) {
    error_log('CampusFind API error: ' . $error->getMessage());
    respond(['error' => 'The request could not be completed.'], 500);
}
