CREATE DATABASE IF NOT EXISTS smart_parking_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE smart_parking_db;

CREATE TABLE IF NOT EXISTS parking_transactions (
  id              INT            NOT NULL AUTO_INCREMENT,
  rfid_uid        VARCHAR(50)    NOT NULL,
  entry_time      DATETIME       NOT NULL,
  exit_time       DATETIME       NULL,
  duration_minutes INT           NULL,
  fee             DECIMAL(10,2)  NOT NULL DEFAULT 0,
  status          ENUM('PARKING','COMPLETED') NOT NULL DEFAULT 'PARKING',
  active_uid      VARCHAR(50)    GENERATED ALWAYS AS (
                    IF(status = 'PARKING', rfid_uid, NULL)
                  ) VIRTUAL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_active_parking_uid (active_uid),
  KEY idx_rfid_uid (rfid_uid),
  KEY idx_status (status),
  KEY idx_entry_time (entry_time)
) ENGINE=InnoDB;
