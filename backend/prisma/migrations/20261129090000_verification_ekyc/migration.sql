-- Xác minh NTD: lưu kết quả bước "Xác thực CCCD" (eKYC) của từng lần gửi.

-- AlterTable
ALTER TABLE `employer_verification_requests` ADD COLUMN `ekyc` JSON NULL;
