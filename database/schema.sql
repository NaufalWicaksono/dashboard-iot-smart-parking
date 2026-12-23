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

CREATE TABLE IF NOT EXISTS parking_locations (
  id INT NOT NULL AUTO_INCREMENT,
  slot_code ENUM('H01', 'H02', 'H03') NOT NULL,
  whatsapp_number VARCHAR(20) NULL,
  parked_at DATETIME NOT NULL,
  occupied_at DATETIME NULL,
  notified_at DATETIME NULL,
  released_at DATETIME NULL,
  status ENUM('ACTIVE', 'RELEASED') NOT NULL DEFAULT 'ACTIVE',
  active_slot VARCHAR(3) GENERATED ALWAYS AS (
    IF(status = 'ACTIVE', slot_code, NULL)
  ) VIRTUAL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_active_parking_slot (active_slot),
  KEY idx_location_status (status),
  KEY idx_location_parked_at (parked_at)
) ENGINE=InnoDB;
