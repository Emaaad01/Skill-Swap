// Arabic versions of the backend's error messages (the API answers in English).
// js/api.js uses toArabic() when the page language is Arabic. Anything not listed stays in English;
// moderation reasons already come in Arabic and are left as they are.

const EXACT = {
  // General
  'Something went wrong': 'حدث خطأ، حاول مرة أخرى.',
  'Invalid input': 'يرجى التأكد من البيانات المدخلة.',
  'Bad request': 'طلب غير صالح.',
  'Not found': 'غير موجود.',
  'Conflict': 'حدث تعارض، حدّث الصفحة وحاول مرة أخرى.',
  'Service unavailable': 'الخدمة غير متاحة حالياً.',
  'Database is not reachable': 'تعذّر الاتصال بقاعدة البيانات.',
  'Malformed JSON body': 'طلب غير صالح.',
  'Content-Type must be application/json': 'طلب غير صالح.',

  // Login and accounts
  'Invalid email or password': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'Authentication required': 'يرجى تسجيل الدخول أولاً.',
  'Your session is invalid or has expired, please log in again': 'انتهت الجلسة، سجّل الدخول مرة أخرى.',
  'This account has been suspended': 'تم إيقاف هذا الحساب.',
  'You are not allowed to do this': 'لا تملك صلاحية لهذا الإجراء.',
  'Admins only': 'للمشرفين فقط.',
  'An account with this email already exists': 'يوجد حساب بهذا البريد الإلكتروني بالفعل.',
  'Too many attempts, please try again in 15 minutes': 'محاولات كثيرة، حاول بعد 15 دقيقة.',
  'Too many requests, please slow down': 'طلبات كثيرة، تمهّل قليلاً.',
  'Too many requests, please try again later': 'طلبات كثيرة، حاول لاحقاً.',

  // Form fields
  'Name is required': 'الاسم مطلوب.',
  'Name must be text': 'الاسم يجب أن يكون نصاً.',
  'Name must be 2–80 characters': 'الاسم يجب أن يكون من 2 إلى 80 حرفاً.',
  'Email is required': 'البريد الإلكتروني مطلوب.',
  'Email is too long': 'البريد الإلكتروني طويل جداً.',
  'Must be a valid email': 'أدخل بريداً إلكترونياً صحيحاً.',
  'Password is required': 'كلمة المرور مطلوبة.',
  'Password is too long': 'كلمة المرور طويلة جداً.',
  'Password must be at least 8 characters': 'كلمة المرور يجب ألا تقل عن 8 أحرف.',
  'Password must contain at least one letter': 'كلمة المرور يجب أن تحتوي على حرف واحد على الأقل.',
  'Password must contain at least one digit': 'كلمة المرور يجب أن تحتوي على رقم واحد على الأقل.',
  'Current password is required': 'كلمة المرور الحالية مطلوبة.',
  'Current password is too long': 'كلمة المرور الحالية طويلة جداً.',
  'Current password is incorrect': 'كلمة المرور الحالية غير صحيحة.',
  'New password must be different from the current one': 'كلمة المرور الجديدة يجب أن تختلف عن الحالية.',
  'Bio must be text': 'النبذة يجب أن تكون نصاً.',
  'Bio must be at most 500 characters': 'النبذة يجب ألا تزيد عن 500 حرف.',
  'City must be text': 'المدينة يجب أن تكون نصاً.',
  'City must be at most 80 characters': 'المدينة يجب ألا تزيد عن 80 حرفاً.',
  'City is too long': 'اسم المدينة طويل جداً.',
  'Description must be text': 'الوصف يجب أن يكون نصاً.',
  'Description must be at most 300 characters': 'الوصف يجب ألا يزيد عن 300 حرف.',
  'Search text is too long': 'نص البحث طويل جداً.',
  'Page must be a positive number': 'رقم الصفحة غير صحيح.',

  // Avatar
  'Choose an image file to upload': 'اختر صورة لرفعها.',
  'Image upload failed, please try again': 'فشل رفع الصورة، حاول مرة أخرى.',
  'Image upload is not configured': 'رفع الصور غير متاح حالياً.',

  // Skills
  'Skill name must be text': 'اسم المهارة يجب أن يكون نصاً.',
  'Skill name must be 2–80 characters': 'اسم المهارة يجب أن يكون من 2 إلى 80 حرفاً.',
  'Skill name must contain letters or digits': 'اسم المهارة يجب أن يحتوي على حروف أو أرقام.',
  'Skill name may only contain letters, digits, spaces and + # . -': 'اسم المهارة يقبل الحروف والأرقام والمسافات و + # . - فقط.',
  'Choose a skill from the list or type a new skill name (one of them)': 'اختر مهارة من القائمة أو اكتب اسم مهارة جديدة.',
  'Choose your level for a skill you offer': 'اختر مستواك في المهارة التي تقدمها.',
  'Level only applies to skills you offer': 'المستوى خاص بالمهارات التي تقدمها فقط.',
  'Type must be "offer" or "want"': 'نوع المهارة غير صحيح.',
  'Invalid skill': 'مهارة غير صحيحة.',
  'Invalid category': 'تصنيف غير صحيح.',
  'Skill not found': 'المهارة غير موجودة.',
  'Skill not found in your list': 'المهارة غير موجودة في قائمتك.',
  'You already listed this skill': 'أضفت هذه المهارة من قبل.',
  'You cannot offer and want the same skill': 'لا يمكنك تقديم وطلب نفس المهارة.',
  'This skill already exists (search for it in the list)': 'هذه المهارة موجودة بالفعل، ابحث عنها في القائمة.',

  // Swaps
  'You cannot send a swap request to yourself': 'لا يمكنك إرسال طلب تبادل لنفسك.',
  'You do not offer this skill': 'أنت لا تقدم هذه المهارة.',
  'This user does not offer this skill': 'هذا المستخدم لا يقدم هذه المهارة.',
  'There is already a pending swap request between you and this user': 'يوجد طلب تبادل قيد الانتظار بينك وبين هذا المستخدم.',
  'Swap request not found': 'طلب التبادل غير موجود.',
  'This request was just changed, please refresh': 'تغيّر هذا الطلب للتو، حدّث الصفحة.',
  'You already confirmed this swap, waiting for the other person': 'أكدت هذا التبادل، بانتظار الطرف الآخر.',
  'Message must be text': 'الرسالة يجب أن تكون نصاً.',
  'Message must be at most 500 characters': 'الرسالة يجب ألا تزيد عن 500 حرف.',
  'Invalid swap id': 'طلب غير صحيح.',
  'Invalid user': 'مستخدم غير صحيح.',
  'Invalid user id': 'مستخدم غير صحيح.',
  'Invalid id': 'رقم غير صحيح.',
  'User not found': 'المستخدم غير موجود.',

  // Chat
  'Chat opens once the swap request is accepted': 'تُفتح المحادثة بعد قبول طلب التبادل.',
  'Message is required': 'اكتب رسالة.',
  'Message must be 1–2000 characters': 'الرسالة يجب أن تكون من 1 إلى 2000 حرف.',
  'Slow down: at most 10 messages every 10 seconds': 'تمهّل: 10 رسائل كحد أقصى كل 10 ثوانٍ.',
  'Use either after or before, not both': 'طلب غير صالح.',
  'Invalid message': 'رسالة غير صحيحة.',
  'Invalid message id': 'رسالة غير صحيحة.',

  // Ratings and reports
  'Stars must be a whole number from 1 to 5': 'التقييم يجب أن يكون من 1 إلى 5 نجوم.',
  'Comment must be text': 'التعليق يجب أن يكون نصاً.',
  'Comment must be at most 500 characters': 'التعليق يجب ألا يزيد عن 500 حرف.',
  'You can rate only after both of you confirm the swap is completed': 'يمكنك التقييم بعد أن يؤكد الطرفان اكتمال التبادل.',
  'You already rated this swap': 'قيّمت هذا التبادل من قبل.',
  'Please tell us what happened': 'اكتب ما حدث.',
  'Reason must be text': 'السبب يجب أن يكون نصاً.',
  'Reason must be 5–500 characters': 'السبب يجب أن يكون من 5 إلى 500 حرف.',
  'You cannot report yourself': 'لا يمكنك الإبلاغ عن نفسك.',
  'You already reported this; an admin will review it': 'أبلغت عن هذا من قبل، وسيراجعه المشرف.',

  // Admin
  'A category with this name already exists': 'يوجد تصنيف بهذا الاسم بالفعل.',
  'Category name must be 2–60 characters': 'اسم التصنيف يجب أن يكون من 2 إلى 60 حرفاً.',
  'Category not found': 'التصنيف غير موجود.',
  'Another skill already has this name': 'توجد مهارة أخرى بهذا الاسم.',
  'Write a reason when rejecting a skill': 'اكتب سبب رفض المهارة.',
  'Reason must be 5–255 characters': 'السبب يجب أن يكون من 5 إلى 255 حرفاً.',
  'Only a rejected skill has a rejection reason': 'سبب الرفض خاص بالمهارات المرفوضة فقط.',
  'This skill is used by users or swaps; reject it instead of deleting it': 'المهارة مستخدمة، ارفضها بدلاً من حذفها.',
  'Status must be "approved" or "rejected"': 'الحالة غير صحيحة.',
  'Status must be "resolved" or "dismissed"': 'الحالة غير صحيحة.',
  'Report not found': 'البلاغ غير موجود.',
  'You cannot change another admin': 'لا يمكنك تعديل حساب مشرف آخر.',
  'You cannot change your own account status': 'لا يمكنك تغيير حالة حسابك.',
};

const STATUS_AR = {
  pending: 'قيد الانتظار', accepted: 'مقبول', rejected: 'مرفوض', cancelled: 'ملغي',
  completed: 'مكتمل', closed: 'مغلق', resolved: 'تمت معالجته', dismissed: 'مرفوض',
};

const ACTION_AR = { accept: 'قبول', reject: 'رفض', cancel: 'إلغاء', complete: 'إكمال' };

// Messages with a value inside them.
const PATTERNS = [
  [/^This request is already (\w+)$/, (s) => `هذا الطلب ${STATUS_AR[s] || s} بالفعل.`],
  [/^Only the (sender|receiver) can (\w+) this request$/, (who, action) =>
    `${who === 'sender' ? 'المُرسِل' : 'المُستقبِل'} فقط يمكنه ${ACTION_AR[action] || action} هذا الطلب.`],
  [/^This report is already (\w+)$/, (s) => `هذا البلاغ ${STATUS_AR[s] || s} بالفعل.`],
  [/^This category has (\d+) skill\(s\)/, (n) => `هذا التصنيف فيه ${n} مهارة، انقلها أو احذفها أولاً.`],
  [/^You already listed this skill as (an offer|a want)$/, (t) =>
    `أضفت هذه المهارة من قبل ${t === 'an offer' ? 'كمهارة تقدمها' : 'كمهارة تريد تعلمها'}.`],
  [/^Message must be 1–(\d+) characters$/, (n) => `الرسالة يجب أن تكون من 1 إلى ${n} حرف.`],
  [/^Limit must be 1–\d+$/, () => 'طلب غير صالح.'],
  [/must be one of:/, () => 'القيمة المختارة غير صحيحة.'],
  [/^Invalid \w+$/, () => 'قيمة غير صحيحة.'],
  [/^Route .* not found$/, () => 'غير موجود.'],
  [/^Upload error/, () => 'فشل رفع الصورة، حاول مرة أخرى.'],
];

/** The Arabic version of one English API message, or the message unchanged. */
export function toArabic(message) {
  if (!message || /[؀-ۿ]/.test(message)) return message; // empty, or already Arabic
  if (EXACT[message]) return EXACT[message];

  for (const [pattern, build] of PATTERNS) {
    const match = message.match(pattern);
    if (match) return build(...match.slice(1));
  }
  return message;
}
