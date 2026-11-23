-- Chuyển danh mục khu vực sang 2 cấp theo đơn vị hành chính mới (từ 01/07/2025):
-- Tỉnh/Thành phố (34) → Phường/Xã/Đặc khu (3.321). Bỏ cấp Quận/Huyện.
--
-- Mã phường/xã mới trùng số với mã cũ nhưng là đơn vị khác, nên không chuyển đổi được tự động:
-- xoá toàn bộ khu vực cũ và bỏ liên kết khu vực ở hồ sơ NTD, yêu cầu xác minh, tin tuyển dụng,
-- khu vực mong muốn của sinh viên. Chạy `npm run prisma:seed` sau migration để nạp danh mục mới.

-- Bỏ liên kết tới khu vực cũ
UPDATE `employer_profiles` SET `location_id` = NULL, `registered_location_id` = NULL;
UPDATE `employer_verification_requests` SET `location_id` = NULL;
UPDATE `job_posts` SET `location_id` = NULL, `province_id` = NULL;
DELETE FROM `student_preferred_areas`;

-- Xoá khu vực cũ (con trước, cha sau)
DELETE FROM `locations` WHERE `level` = 'WARD';
DELETE FROM `locations` WHERE `level` = 'DISTRICT';
DELETE FROM `locations`;

-- DropIndex
DROP INDEX `job_posts_province_id_district_id_idx` ON `job_posts`;

-- AlterTable
ALTER TABLE `job_posts` DROP COLUMN `district_id`;

-- AlterTable
ALTER TABLE `locations` MODIFY `level` ENUM('PROVINCE', 'WARD') NOT NULL;

-- CreateIndex
CREATE INDEX `job_posts_province_id_idx` ON `job_posts`(`province_id`);
