-- Database setup
CREATE DATABASE IF NOT EXISTS campusfind
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE campusfind;

-- User accounts
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  detail VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  phone VARCHAR(40) DEFAULT NULL,
  program VARCHAR(190) DEFAULT NULL,
  role ENUM('Student', 'Admin') NOT NULL DEFAULT 'Student',
  staff_type ENUM('Staff', 'Administrator') DEFAULT NULL,
  password_hash VARCHAR(255) NOT NULL,
  is_suspended TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_detail (detail)
) ENGINE=InnoDB;

-- Lost and found item reports
CREATE TABLE IF NOT EXISTS items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  report_id VARCHAR(32) NOT NULL UNIQUE,
  type ENUM('Lost', 'Found') NOT NULL,
  category VARCHAR(60) NOT NULL,
  name VARCHAR(160) NOT NULL,
  colour VARCHAR(100) NOT NULL,
  location VARCHAR(190) NOT NULL,
  item_date DATE NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(30) NOT NULL,
  owner_id CHAR(36) NOT NULL,
  image_data MEDIUMTEXT DEFAULT NULL,
  original_submission MEDIUMTEXT DEFAULT NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  published_at TIMESTAMP NULL DEFAULT NULL,
  taken_at TIMESTAMP NULL DEFAULT NULL,
  image_mode ENUM('photo', 'icon') NOT NULL DEFAULT 'photo',
  display_icon VARCHAR(32) DEFAULT NULL,
  secret TEXT DEFAULT NULL,
  collection VARCHAR(190) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_items_owner FOREIGN KEY (owner_id) REFERENCES users(id)
    ON DELETE CASCADE,
  INDEX idx_items_type_date (type, item_date),
  INDEX idx_items_owner (owner_id)
) ENGINE=InnoDB;

-- Ownership claims
CREATE TABLE IF NOT EXISTS claims (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  claim_ref VARCHAR(32) NOT NULL UNIQUE,
  item_id BIGINT UNSIGNED NOT NULL,
  user_id CHAR(36) NOT NULL,
  status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  verification TEXT NOT NULL,
  admin_note TEXT DEFAULT NULL,
  created_at DATE NOT NULL,
  resolved_at DATE DEFAULT NULL,
  CONSTRAINT fk_claims_item FOREIGN KEY (item_id) REFERENCES items(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_claims_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  UNIQUE KEY uq_claim_item_user (item_id, user_id),
  INDEX idx_claims_status_date (status, created_at)
) ENGINE=InnoDB;
