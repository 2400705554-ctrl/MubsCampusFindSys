<?php
declare(strict_types=1);

// Restrict setup to command-line use
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Database configuration
$host = getenv('CAMPUSFIND_DB_HOST') ?: '127.0.0.1';
$name = getenv('CAMPUSFIND_DB_NAME') ?: 'campusfind';
$dbUser = getenv('CAMPUSFIND_DB_USER') ?: 'root';
$dbPassword = getenv('CAMPUSFIND_DB_PASSWORD') ?: '';

try {
    $pdo = new PDO(
        "mysql:host={$host};dbname={$name};charset=utf8mb4",
        $dbUser,
        $dbPassword,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );
    if ((int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'Admin'")->fetchColumn() > 0) {
        fwrite(STDERR, "An administrator already exists. Create additional staff accounts after signing in.\n");
        exit(1);
    }

    $name = trim((string)readline('Administrator name: '));
    $email = strtolower(trim((string)readline('MUBS or Gmail email: ')));
    $detail = trim((string)readline('Staff ID / department: '));
    $password = (string)readline('Password (at least 6 characters): ');
    if ($name === '' || $detail === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        !preg_match('/@(?:mubs\.ac\.ug|gmail\.com)$/D', $email) || strlen($password) < 6) {
        fwrite(STDERR, "Invalid details. Use a MUBS or Gmail address and a password of at least 6 characters.\n");
        exit(1);
    }

    $id = sprintf(
        '%08x-%04x-4%03x-%04x-%012x',
        random_int(0, 0xffffffff), random_int(0, 0xffff),
        random_int(0, 0xfff), random_int(0, 0x3fff) | 0x8000,
        random_int(0, 0xffffffffffff)
    );
    $statement = $pdo->prepare(
        "INSERT INTO users (id, name, detail, email, role, staff_type, password_hash)
         VALUES (?, ?, ?, ?, 'Admin', 'Administrator', ?)"
    );
    $statement->execute([$id, $name, $detail, $email, password_hash($password, PASSWORD_DEFAULT)]);
    fwrite(STDOUT, "Administrator created. Sign in using {$email} and the password you entered.\n");
} catch (Throwable $error) {
    fwrite(STDERR, "Could not create administrator: {$error->getMessage()}\n");
    exit(1);
}
