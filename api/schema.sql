CREATE DATABASE IF NOT EXISTS numera
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE numera;

CREATE TABLE IF NOT EXISTS quiz_results (
  client_id VARCHAR(100) NOT NULL,
  user_id VARCHAR(100) NOT NULL,
  username VARCHAR(80) NOT NULL,
  student_name VARCHAR(100) NOT NULL,
  result_type ENUM('Evaluasi', 'Latihan') NOT NULL,
  correct_count SMALLINT UNSIGNED NOT NULL,
  total_count SMALLINT UNSIGNED NOT NULL,
  score TINYINT UNSIGNED NOT NULL,
  passing_score TINYINT UNSIGNED NOT NULL,
  result_status ENUM('Tuntas', 'Belum Tuntas') NOT NULL,
  completed_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (client_id),
  KEY idx_completed_at (completed_at),
  KEY idx_result_type (result_type)
) ENGINE=InnoDB;
