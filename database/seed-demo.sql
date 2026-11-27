-- Synthetic local MVP fixtures only. Run through the Step 4.9 installer.
-- Installer uses one transaction and checks uniqueness before commit.
-- No user accounts are inserted here.
INSERT INTO schools (name) SELECT 'مدرسة شراع التجريبية 1 (MVP)' WHERE NOT EXISTS (SELECT 1 FROM schools WHERE name = 'مدرسة شراع التجريبية 1 (MVP)');
SET @s1 = (SELECT school_id FROM schools WHERE name = 'مدرسة شراع التجريبية 1 (MVP)');
INSERT INTO school_classes (school_id, grade_name, section_name) SELECT @s1, 'الثامن', 'أ' WHERE NOT EXISTS (SELECT 1 FROM school_classes WHERE school_id = @s1 AND grade_name = 'الثامن' AND section_name = 'أ');
INSERT INTO school_classes (school_id, grade_name, section_name) SELECT @s1, 'الثامن', 'ب' WHERE NOT EXISTS (SELECT 1 FROM school_classes WHERE school_id = @s1 AND grade_name = 'الثامن' AND section_name = 'ب');
INSERT INTO school_classes (school_id, grade_name, section_name) SELECT @s1, 'التاسع', 'أ' WHERE NOT EXISTS (SELECT 1 FROM school_classes WHERE school_id = @s1 AND grade_name = 'التاسع' AND section_name = 'أ');
INSERT INTO school_classes (school_id, grade_name, section_name) SELECT @s1, 'التاسع', 'ب' WHERE NOT EXISTS (SELECT 1 FROM school_classes WHERE school_id = @s1 AND grade_name = 'التاسع' AND section_name = 'ب');
INSERT INTO subjects (school_id, name) SELECT @s1, 'العلوم' WHERE NOT EXISTS (SELECT 1 FROM subjects WHERE school_id = @s1 AND name = 'العلوم');
INSERT INTO subjects (school_id, name) SELECT @s1, 'الرياضيات' WHERE NOT EXISTS (SELECT 1 FROM subjects WHERE school_id = @s1 AND name = 'الرياضيات');
SET @c = (SELECT class_id FROM school_classes WHERE school_id = @s1 AND grade_name = 'الثامن' AND section_name = 'أ');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s1, @c, 'طالب تجريبي 1-1', 'student' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s1 AND class_id = @c AND full_name = 'طالب تجريبي 1-1' AND role = 'student');
SET @c = (SELECT class_id FROM school_classes WHERE school_id = @s1 AND grade_name = 'الثامن' AND section_name = 'ب');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s1, @c, 'طالب تجريبي 1-2', 'student' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s1 AND class_id = @c AND full_name = 'طالب تجريبي 1-2' AND role = 'student');
SET @c = (SELECT class_id FROM school_classes WHERE school_id = @s1 AND grade_name = 'التاسع' AND section_name = 'أ');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s1, @c, 'طالب تجريبي 1-3', 'student' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s1 AND class_id = @c AND full_name = 'طالب تجريبي 1-3' AND role = 'student');
SET @c = (SELECT class_id FROM school_classes WHERE school_id = @s1 AND grade_name = 'التاسع' AND section_name = 'ب');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s1, @c, 'طالب تجريبي 1-4', 'student' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s1 AND class_id = @c AND full_name = 'طالب تجريبي 1-4' AND role = 'student');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s1, NULL, 'معلم تجريبي 1-1', 'teacher' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s1 AND class_id IS NULL AND full_name = 'معلم تجريبي 1-1' AND role = 'teacher');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s1, NULL, 'معلم تجريبي 1-2', 'teacher' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s1 AND class_id IS NULL AND full_name = 'معلم تجريبي 1-2' AND role = 'teacher');
INSERT INTO schools (name) SELECT 'مدرسة شراع التجريبية 2 (MVP)' WHERE NOT EXISTS (SELECT 1 FROM schools WHERE name = 'مدرسة شراع التجريبية 2 (MVP)');
SET @s2 = (SELECT school_id FROM schools WHERE name = 'مدرسة شراع التجريبية 2 (MVP)');
INSERT INTO school_classes (school_id, grade_name, section_name) SELECT @s2, 'الثامن', 'أ' WHERE NOT EXISTS (SELECT 1 FROM school_classes WHERE school_id = @s2 AND grade_name = 'الثامن' AND section_name = 'أ');
INSERT INTO school_classes (school_id, grade_name, section_name) SELECT @s2, 'الثامن', 'ب' WHERE NOT EXISTS (SELECT 1 FROM school_classes WHERE school_id = @s2 AND grade_name = 'الثامن' AND section_name = 'ب');
INSERT INTO school_classes (school_id, grade_name, section_name) SELECT @s2, 'التاسع', 'أ' WHERE NOT EXISTS (SELECT 1 FROM school_classes WHERE school_id = @s2 AND grade_name = 'التاسع' AND section_name = 'أ');
INSERT INTO school_classes (school_id, grade_name, section_name) SELECT @s2, 'التاسع', 'ب' WHERE NOT EXISTS (SELECT 1 FROM school_classes WHERE school_id = @s2 AND grade_name = 'التاسع' AND section_name = 'ب');
INSERT INTO subjects (school_id, name) SELECT @s2, 'العلوم' WHERE NOT EXISTS (SELECT 1 FROM subjects WHERE school_id = @s2 AND name = 'العلوم');
INSERT INTO subjects (school_id, name) SELECT @s2, 'الرياضيات' WHERE NOT EXISTS (SELECT 1 FROM subjects WHERE school_id = @s2 AND name = 'الرياضيات');
SET @c = (SELECT class_id FROM school_classes WHERE school_id = @s2 AND grade_name = 'الثامن' AND section_name = 'أ');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s2, @c, 'طالب تجريبي 2-1', 'student' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s2 AND class_id = @c AND full_name = 'طالب تجريبي 2-1' AND role = 'student');
SET @c = (SELECT class_id FROM school_classes WHERE school_id = @s2 AND grade_name = 'الثامن' AND section_name = 'ب');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s2, @c, 'طالب تجريبي 2-2', 'student' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s2 AND class_id = @c AND full_name = 'طالب تجريبي 2-2' AND role = 'student');
SET @c = (SELECT class_id FROM school_classes WHERE school_id = @s2 AND grade_name = 'التاسع' AND section_name = 'أ');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s2, @c, 'طالب تجريبي 2-3', 'student' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s2 AND class_id = @c AND full_name = 'طالب تجريبي 2-3' AND role = 'student');
SET @c = (SELECT class_id FROM school_classes WHERE school_id = @s2 AND grade_name = 'التاسع' AND section_name = 'ب');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s2, @c, 'طالب تجريبي 2-4', 'student' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s2 AND class_id = @c AND full_name = 'طالب تجريبي 2-4' AND role = 'student');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s2, NULL, 'معلم تجريبي 2-1', 'teacher' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s2 AND class_id IS NULL AND full_name = 'معلم تجريبي 2-1' AND role = 'teacher');
INSERT INTO school_roster (school_id, class_id, full_name, role) SELECT @s2, NULL, 'معلم تجريبي 2-2', 'teacher' WHERE NOT EXISTS (SELECT 1 FROM school_roster WHERE school_id = @s2 AND class_id IS NULL AND full_name = 'معلم تجريبي 2-2' AND role = 'teacher');
