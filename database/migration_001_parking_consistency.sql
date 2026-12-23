CREATE TABLE IF NOT EXISTS parking_slots (
  id INT NOT NULL AUTO_INCREMENT,
  slot_code VARCHAR(3) NOT NULL,
  status ENUM('EMPTY', 'OCCUPIED') NOT NULL DEFAULT 'EMPTY',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_slot_code (slot_code)
) ENGINE=InnoDB;

INSERT INTO parking_slots (slot_code, status) VALUES
  ('H01', 'EMPTY'), ('H02', 'EMPTY'), ('H03', 'EMPTY')
ON DUPLICATE KEY UPDATE slot_code = VALUES(slot_code);

CREATE TABLE IF NOT EXISTS parking_transactions_log (
  id INT NOT NULL AUTO_INCREMENT,
  session_id INT NULL,
  rfid_uid VARCHAR(50) NOT NULL,
  transaction_type ENUM('IN', 'OUT') NOT NULL,
  transaction_time DATETIME NOT NULL,
  result ENUM('SUCCESS', 'REJECTED') NOT NULL,
  PRIMARY KEY (id),
  KEY idx_log_uid_time (rfid_uid, transaction_time),
  KEY idx_log_session (session_id),
  CONSTRAINT fk_log_session FOREIGN KEY (session_id) REFERENCES parking_transactions(id) ON DELETE SET NULL
) ENGINE=InnoDB;

ALTER TABLE parking_transactions MODIFY status ENUM('PARKING', 'ACTIVE', 'COMPLETED') NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE parking_transactions DROP INDEX uq_active_parking_uid;
ALTER TABLE parking_transactions DROP COLUMN active_uid;
ALTER TABLE parking_transactions ADD COLUMN active_uid VARCHAR(50) GENERATED ALWAYS AS (IF(status IN ('PARKING', 'ACTIVE'), rfid_uid, NULL)) VIRTUAL;
ALTER TABLE parking_transactions ADD UNIQUE KEY uq_active_parking_uid (active_uid);
ALTER TABLE parking_transactions ADD INDEX idx_active_uid_status (rfid_uid, status);
