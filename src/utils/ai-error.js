'use strict';
const definitions = Object.freeze({
  AI_CONFIG: [500, 'إعدادات المكون الذكي غير صالحة.'],
  AI_DISABLED: [503, 'المكون الذكي غير مفعّل.'],
  AI_INPUT: [400, 'بيانات طلب المكون الذكي غير صالحة.'],
  AI_USER_LIMIT: [429, 'بلغت الحد اليومي للمعالجة الذكية.'],
  AI_DAILY_LIMIT: [429, 'بلغ النظام الحد اليومي للمعالجة الذكية.'],
  AI_BUSY: [429, 'المكون الذكي مشغول. حاول لاحقاً.'],
  AI_TIMEOUT: [504, 'انتهت مهلة المعالجة الذكية.'],
  AI_AUTH: [503, 'تعذر مصادقة مزود الذكاء الاصطناعي.'],
  AI_RATE_LIMIT: [429, 'بلغ مزود الخدمة حد الاستخدام.'],
  AI_PROVIDER: [503, 'خدمة الذكاء الاصطناعي غير متاحة حالياً.'],
  AI_OUTPUT: [502, 'لم يُرجع المزود استجابة صالحة.']
});
class AIError extends Error {
  constructor(code) {
    const safe = Object.hasOwn(definitions, code) ? code : 'AI_PROVIDER';
    super(definitions[safe][1]);
    this.name = 'AIError'; this.code = safe; this.status = definitions[safe][0];
  }
}
module.exports = { AIError };
