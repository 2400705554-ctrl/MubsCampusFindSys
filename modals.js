function openItem(itemId) {
  const item = state.items.find(record => record.id === itemId);
  if (!item) return;
  const modal = document.getElementById("modal");
  const owner = users.find(user => user.id === item.owner);
  const alreadyClaimed = state.claims.some(claim => claim.itemId === item.id && claim.userId === state.currentUser);
  const canClaim = Boolean(state.currentUser) && item.type === "Found" && item.status === "Available" && item.owner !== state.currentUser && !alreadyClaimed;
  modal.innerHTML = `<section class="modal item-details-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <header class="item-detail-header">
      <div>
        <p class="eyebrow">${escapeHtml(item.id)} · ${item.type === "Lost" ? "Lost report" : "Found item"}</p>
        <h2 id="modal-title">${escapeHtml(item.name)}</h2>
      </div>
      <button class="item-detail-close" type="button" aria-label="Close item details" data-action="close-modal">×</button>
    </header>
    <div class="item-detail-content">
      <p class="item-detail-description">${escapeHtml(item.description)}</p>
      <div class="item-detail-facts">
        <div><span>Category</span><strong>${escapeHtml(item.category)} · ${escapeHtml(item.colour)}</strong></div>
        <div><span>Location</span><strong>${escapeHtml(item.location)}</strong></div>
        <div><span>Date reported</span><strong>${formatDate(item.date)}</strong></div>
        <div><span>Status</span><strong>${escapeHtml(item.status)}</strong></div>
        ${item.collection ? `<div><span>Collection point</span><strong>${escapeHtml(item.collection)}</strong></div>` : ""}
      </div>
      ${item.image ? `<img class="detail-photo" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">` : ""}
      <p class="item-detail-privacy">Reported by ${escapeHtml(owner?.name || "MUBS community member")}. Personal contact details and verification marks are private.</p>
      ${canClaim ? `<form class="item-claim-form" id="claim-form" data-item="${escapeHtml(item.id)}">
        <label class="claim-verification">Private ownership verification detail
          <textarea name="verification" required minlength="5" maxlength="300" rows="3" placeholder="Describe an identifying mark not shown in this listing."></textarea>
        </label>
        <div class="form-actions"><button type="button" class="button outline" data-action="close-modal">Close</button><button class="button" type="submit">Submit claim</button></div>
      </form>` : `<div class="form-actions"><button type="button" class="button outline" data-action="close-modal">Close</button>${alreadyClaimed ? '<span class="badge pending">Claim already submitted</span>' : ""}</div>`}
    </div>
  </section>`;
  modal.hidden = false;
}

function openAuthModal(initialTab = "signin") {
  const modal = document.getElementById("modal");
  modal.innerHTML = `<section class="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
    <header class="auth-header">
      <div><p>MUBS CAMPUSFIND <span>·</span> Makerere University Business School</p><h2 id="auth-title">Campus Lost &amp; Found Portal</h2></div>
      <button class="auth-close" type="button" aria-label="Close sign in" data-action="close-modal">×</button>
    </header>
    <div class="auth-tabs" role="tablist" aria-label="Account options">
      <button type="button" class="auth-tab active" id="auth-signin-tab" role="tab" aria-selected="true" aria-controls="auth-signin-panel">Sign In</button>
      <button type="button" class="auth-tab" id="auth-register-tab" role="tab" aria-selected="false" aria-controls="auth-register-panel">Student Registration</button>
    </div>
    <div class="auth-panel" id="auth-signin-panel" role="tabpanel" aria-labelledby="auth-signin-tab">
      <form id="auth-sign-in">
        <fieldset class="auth-role-field"><legend>Select User Role</legend>
          <label class="auth-role-option active"><input type="radio" name="auth-role" value="Student" checked><span aria-hidden="true">♧</span> MUBS Student</label>
          <label class="auth-role-option"><input type="radio" name="auth-role" value="Admin"><span aria-hidden="true">♢</span> Staff / Security</label>
        </fieldset>
        <label class="auth-field" id="auth-identity-label">Registration Number or Email<input id="auth-identity" name="identity" required autocomplete="username" placeholder="e.g. 21/U/14298/EVE or student@mubs.ac.ug"></label>
        <label class="auth-field">Password<input name="password" type="password" required autocomplete="current-password"></label>
        <button class="button auth-submit" type="submit">Sign In to CampusFind <span aria-hidden="true">→</span></button>
      </form>
    </div>
    <div class="auth-panel" id="auth-register-panel" role="tabpanel" aria-labelledby="auth-register-tab" hidden>
      <form id="auth-register">
        <label class="auth-field">Full Student Name<input name="name" required autocomplete="name" placeholder="e.g. Kato Jonathan"></label>
        <div class="auth-register-grid">
          <label class="auth-field">MUBS Reg. Number<input name="detail" required placeholder="24/U/05554 (optional /PS)" aria-describedby="registration-email-hint"></label>
          <label class="auth-field">Phone (WhatsApp)<input name="phone" type="tel" required autocomplete="tel" placeholder="+256 701 000 000"></label>
        </div>
        <label class="auth-field">MUBS Email Address<input name="email" type="email" required autocomplete="email" placeholder="student@mubs.ac.ug" aria-describedby="registration-email-hint"></label>
        <label class="auth-field">Password<input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
        <p class="auth-hint">Use at least 6 characters. Your password is stored securely as a hash.</p>
        <p class="auth-hint" id="registration-email-hint">Use your @mubs.ac.ug email. Its numeric username must start with your registration year and end with the student number in your registration number. Campus suffixes such as /DAY or /PS are optional.</p>
        <label class="auth-field">FACULTY/PROGRAMME
          <select name="program" required>
            <optgroup label="Bachelor's Programmes">
              <option>Bachelor of Travel and Tourism Management</option>
              <option>Bachelor of International Business</option>
              <option>Bachelor of Business Computing</option>
              <option>Bachelor of Business Statistics</option>
              <option>Bachelor of Catering and Hotel Management</option>
              <option>Bachelor of Commerce</option>
              <option>Bachelor of Entrepreneurship</option>
              <option>Bachelor of Human Resource Management</option>
              <option>Bachelor of Leadership and Governance</option>
              <option>Bachelor of Transport and Logistics Management</option>
              <option>Bachelor of Leisure and Hospitality Management</option>
              <option>Bachelor of Office and Information Management</option>
              <option>Bachelor of Procurement and Supply Chain Management</option>
              <option>Bachelor of Science in Accounting</option>
              <option>Bachelor of Science in Finance</option>
              <option>Bachelor of Science in Marketing</option>
              <option>Bachelor of Arts in Economics</option>
              <option>Bachelor of Business Administration</option>
              <option>Bachelor of Leisure Events and Hotel Management</option>
            </optgroup>
            <optgroup label="Diploma Programmes">
              <option>Diploma in Procurement and Logistics Management</option>
              <option>Diploma in Human Resource Management</option>
              <option>Diploma in Hotel and Restaurant Business Management</option>
              <option>Diploma in Entrepreneurship and Small Business Management</option>
              <option>Diploma in Computer Science</option>
              <option>Diploma in Business Administration</option>
              <option>Diploma in Accounting and Finance</option>
              <option>Diploma in Catering and Hotel Operations</option>
              <option>Diploma in Procurement and Supply Chain Management</option>
              <option>Diploma in Business Intelligence and Data Analytics</option>
            </optgroup>
            <optgroup label="Certificate Programmes">
              <option>Certificate in Entrepreneurship and Small Business Management Year 1</option>
              <option>National Certificate in Business Administration Year 1</option>
              <option>National Certificate in Business Administration Year 2</option>
              <option>Higher Education Certificate in Business Studies</option>
            </optgroup>
            <optgroup label="Master's Programmes">
              <option>Master of Science in Procurement and Supply Chain Management</option>
              <option>Master of Hospitality and Tourism Management</option>
              <option>Master of Business Administration</option>
              <option>Master of Business Psychology</option>
              <option>Master of International Business</option>
              <option>Master of Economic Policy and Management</option>
              <option>Master of Science in Leadership and Governance</option>
              <option>Master of Human Resource Management</option>
              <option>Master of Science in Entrepreneurship</option>
              <option>Master of Science in Marketing</option>
              <option>Master of Science in Banking and Investment Management</option>
              <option>Master of Energy Economics and Governance</option>
              <option>Master of Business Administration - Modular</option>
              <option>Master of International Business - Modular</option>
            </optgroup>
            <optgroup label="Doctoral Programmes">
              <option>Doctor of Energy Economics and Governance</option>
              <option>Doctor of Business Administration</option>
              <option>Doctor of Philosophy</option>
              <option>PhD by Research</option>
            </optgroup>
            <option>Other</option>
          </select>
        </label>
        <button class="button auth-submit" type="submit">✓ &nbsp; Create Student Account</button>
      </form>
    </div>
  </section>`;
  modal.hidden = false;
  const tab = document.getElementById(initialTab === "register" ? "auth-register-tab" : "auth-signin-tab");
  if (initialTab === "register") tab.click();
  tab.focus();
}

function openStaffRegistrationModal() {
  if (currentUser().role !== "Admin") {
    toast("Only an existing admin can register staff accounts.");
    return;
  }
  const modal = document.getElementById("modal");
  modal.innerHTML = `<section class="auth-modal staff-registration-modal" role="dialog" aria-modal="true" aria-labelledby="staff-registration-title">
    <header class="auth-header">
      <div><p>RESTRICTED ACCESS <span>·</span> STAFF &amp; ADMINISTRATION</p><h2 id="staff-registration-title">Create Staff / Admin Account</h2></div>
      <button class="auth-close" type="button" aria-label="Close staff registration" data-action="close-modal">×</button>
    </header>
    <div class="auth-panel">
      <form id="staff-register">
        <label class="auth-field">Full Name<input name="name" required autocomplete="name" placeholder="e.g. Alex Namusoke"></label>
        <div class="auth-register-grid">
          <label class="auth-field">Staff ID / Department<input name="detail" required placeholder="e.g. Student Affairs"></label>
          <label class="auth-field">Account Type<select name="staffType" required><option value="Staff">Staff / Security</option><option value="Administrator">Administrator</option></select></label>
        </div>
        <label class="auth-field">Work / Contact Email<input name="email" type="email" required autocomplete="email" placeholder="name@mubs.ac.ug or name@gmail.com"></label>
        <label class="auth-field">Temporary Password<input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
        <p class="auth-hint">Use a @mubs.ac.ug or @gmail.com address. Staff accounts access CampusFind administration; students should register through the student sign-up form.</p>
        <div class="form-actions"><button type="button" class="button outline" data-action="close-modal">Cancel</button><button class="button dark" type="submit">Create Staff / Admin Account</button></div>
      </form>
    </div>
  </section>`;
  modal.hidden = false;
  modal.querySelector('[name="name"]').focus();
}

