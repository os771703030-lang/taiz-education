# 9.2 – بوابتان مستقلتان للطالب والمعلم

- الصفحة الرئيسية تقود مباشرة إلى بوابة الطالب أو المعلم.
- `/auth/student-login.html` و`/auth/student-register.html` للطالب (المدرسة والصف والشعبة والاسم).
- `/auth/teacher-login.html` و`/auth/teacher-register.html` للمعلم (المدرسة والاسم دون الصف والشعبة).
- الروابط القديمة `/auth/login.html` و`/auth/register.html` تفتح اختيار البوابة بدلاً من نموذج مشترك.
- تسجيل الخروج وانتهاء المصادقة يعيدان المستخدم إلى بوابته.
- يرسل نموذج الدخول الدور المتوقع. تتحقق خدمة المصادقة من الدور الحقيقي قبل إصدار JWT؛ الدور الاختياري يحافظ على توافق عملاء API القدامى، ولا يغير صلاحيات الحساب. لا يوجد تغيير للجداول أو كلمات المرور أو نطاق الذكاء الاصطناعي.
- اختبارات: `node tests/auth-portals.test.js` (اعتماديات محاكية)، `node tests/modern-ui.test.js`، `python tests/browser-auth-embedded.py` (Chromium، API وتنقل محاكيان؛ يتطلب playwright وbs4). اختبار `tests/browser-auth-portals.py` يتطلب بيئة تسمح بالتنقل إلى localhost؛ منعته بيئة الإعداد الحالية. أضيف اختبار الدور أيضاً إلى `npm run test:integration`، ولم ينفذ فعلياً هنا.
- التشغيل: نقل .env وuploads من نسخة 9.1 المحلية، npm ci، npm test، npm run test:integration، npm run dev. لا تعيد إنشاء قاعدة البيانات. استخدم أصل الموقع والمتصفح السابقين لاسترجاع التقدم المحلي.
