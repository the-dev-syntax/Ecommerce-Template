import { businessStartingInfo as info } from './business-starting-info'
import { LEGAL_NAME_AR, STORE_NAME } from './store-identity'

type LocalizedPage = {
  title: string
  content: string
}

type SeededPageTranslation = LocalizedPage & {
  slug: string
  englishTitle: string
  markers: string[]
}

const seededTranslations: SeededPageTranslation[] = [
  {
    slug: 'about-us',
    englishTitle: 'About Us',
    title: 'من نحن',
    markers: ['dermatologist-inspired skincare', 'Thank you for choosing'],
    content: `مرحبًا بكم في **${STORE_NAME}**، وجهتكم الموثوقة لمنتجات العناية بالبشرة المستوحاة من خبرة الصيادلة ومستلزمات الصيدلية والعناية اليومية. يسعدنا أن نقدم لكم مجموعة **HDH Derma** إلى جانب منتجات مختارة بعناية للعناية بالصحة والجمال والعناية الشخصية.

${info.copy.descriptionAr}

مهمتنا هي توفير عناية فعالة وأصلية بالبشرة ومستلزمات الصيدلية في جميع أنحاء المملكة العربية السعودية — بدعم من صيادلة ذوي خبرة، ومدفوعات آمنة، وتوصيل موثوق، وخدمة عملاء سريعة الاستجابة.

شكرًا لاختياركم **${STORE_NAME}** — نتطلع إلى دعم صحتكم وثقتكم كل يوم.`,
  },
  {
    slug: 'contact-us',
    englishTitle: 'Contact Us',
    title: 'اتصل بنا',
    markers: ['Customer Support', 'Head Office'],
    content: `نحن هنا لمساعدتكم. إذا كانت لديكم أي أسئلة أو استفسارات أو ملاحظات، يرجى التواصل معنا.

**خدمة العملاء**
- البريد الإلكتروني: ${info.contact.email}
- الهاتف: ${info.contact.phone}

**المقر الرئيسي**
- العنوان: ${info.contact.addressAr}
- الهاتف: ${info.contact.phone}

نتطلع إلى خدمتكم. رضاكم هو أولويتنا.`,
  },
  {
    slug: 'privacy-policy',
    englishTitle: 'Privacy Policy',
    title: 'سياسة الخصوصية',
    markers: ['Effective Date:', 'Information We Collect', 'How We Use Your Information'],
    content: `**تاريخ السريان:** 1 يناير 2025

## 1. من نحن

تدير ${LEGAL_NAME_AR} ("${STORE_NAME}"، "نحن"، "لنا" أو "خاصتنا") الموقع الإلكتروني ومنصة التجارة الإلكترونية على ${info.identity.domain}. ونحن المتحكم في البيانات المسؤول عن معلوماتكم الشخصية.

**للتواصل:** ${info.contact.email} — ${info.contact.addressAr}

## 2. المعلومات التي نجمعها

نجمع بيانات الهوية والتواصل والبيانات المالية وبيانات المعاملات والبيانات التقنية وبيانات الاستخدام والتسويق حسب الحاجة لمعالجة الطلبات وتقديم الدعم.

## 3. كيفية استخدام معلوماتكم

نستخدم بياناتكم لمعالجة الطلبات والمدفوعات، والامتثال لقوانين الضرائب وحماية المستهلك، وكشف الاحتيال، وتحسين خدماتنا، مع الحصول على الموافقة التسويقية.

## 4. ملفات تعريف الارتباط

نستخدم ملفات تعريف ارتباط ضرورية تمامًا وملفات تحليلات وملفات تسويقية وملفات تفضيلات. يمكنكم إدارة تفضيلاتكم عبر لافتة ملفات تعريف الارتباط أو إعدادات المتصفح.

## 5. المشاركة

نشارك البيانات مع معالجي المدفوعات وشركاء التوصيل ومقدمي البريد الإلكتروني والبنية السحابية فقط عند الحاجة. ولا نبيع المعلومات الشخصية.

## 6. الاحتفاظ بالبيانات

يتم الاحتفاظ ببيانات الحساب طالما كان الحساب نشطًا لمدة 3 سنوات إضافية؛ وسجلات الطلبات لمدة 7 سنوات للامتثال الضريبي؛ والموافقة التسويقية حتى سحبها.

## 7. حقوقكم

يرجى التواصل مع ${info.contact.email} للوصول إلى بياناتكم أو تصحيحها أو حذفها. نرد خلال 30 يومًا.

## 8. الأمان

نستخدم HTTPS، والمدفوعات المشفرة برمز، وتجزئة كلمات المرور باستخدام bcrypt، ومراجعات أمنية دورية.`,
  },
  {
    slug: 'conditions-of-use',
    englishTitle: 'Conditions of Use',
    title: 'شروط الاستخدام',
    markers: ['Governing Law', 'Limitation of Liability', 'Orders and Pricing'],
    content: `${LEGAL_NAME_AR} تدير ${STORE_NAME}. باستخدامكم موقع ${STORE_NAME} (${info.identity.domain}) وتقديم الطلبات، فإنكم توافقون على شروط الاستخدام هذه.

## 1. الحسابات

أنتم مسؤولون عن الحفاظ على سرية بيانات الدخول إلى حسابكم وعن جميع الأنشطة التي تتم من خلاله.

## 2. الطلبات والأسعار

جميع الأسعار بالريال السعودي (SAR) ما لم يُذكر خلاف ذلك، وتشمل ضريبة القيمة المضافة المطبقة. نحتفظ بالحق في إلغاء الطلبات في حال وجود أخطاء في الأسعار أو الاشتباه في الاحتيال.

## 3. معلومات المنتجات

نبذل كل جهدنا لعرض معلومات المنتجات بدقة. قد تختلف الألوان والصور قليلًا عن المنتج الفعلي.

## 4. حدود المسؤولية

لا تتحمل ${LEGAL_NAME_AR} المسؤولية عن الأضرار غير المباشرة أو التبعية الناتجة عن استخدام الموقع أو المنتجات، وذلك في الحدود التي يسمح بها القانون.

## 5. القانون الواجب التطبيق

تخضع هذه الشروط لقوانين المملكة العربية السعودية.

للتواصل: ${info.contact.email}`,
  },
  {
    slug: 'returns-policy',
    englishTitle: 'Returns Policy',
    title: 'سياسة الإرجاع',
    markers: ['Returns and Refunds', 'Non-Returnable Items', 'How to Return'],
    content: `## الإرجاع والاسترداد

نحرص على رضاكم عن عملية الشراء. إذا لم تكونوا راضين، يمكنكم طلب الإرجاع خلال المدة المطبقة.

## المنتجات المؤهلة للإرجاع

- المنتجات غير المفتوحة في عبوتها الأصلية خلال 14 يومًا من الاستلام.
- المنتجات المعيبة أو التالفة التي يتم الإبلاغ عنها خلال 7 أيام من الاستلام.

## المنتجات غير القابلة للإرجاع

- منتجات العناية بالبشرة ومستحضرات التجميل والعناية الشخصية المفتوحة أو المستخدمة (لأسباب تتعلق بالصحة والسلامة) غير قابلة للإرجاع أو الاسترداد.
- بطاقات الهدايا غير قابلة للإرجاع أو الاسترداد.

## الاسترداد

تتم إعادة المبالغ المستردة المعتمدة إلى وسيلة الدفع الأصلية. وتعتمد مدة المعالجة على مزود خدمة الدفع.

## كيفية الإرجاع

يرجى التواصل مع ${info.contact.email} مع إرفاق رقم الطلب وسبب الإرجاع. سيرشدكم فريقنا خلال الإجراءات.

${LEGAL_NAME_AR} — ${info.contact.email}`,
  },
  {
    slug: 'shipping',
    englishTitle: 'Shipping',
    title: 'الشحن',
    markers: ['Shipping Policy', 'Delivery Areas', 'Order Tracking'],
    content: `## سياسة الشحن

${LEGAL_NAME_AR}

## مناطق التوصيل

نوصل إلى جميع مناطق المملكة العربية السعودية. تعتمد مدة التوصيل على خيار الشحن المحدد عند الدفع.

## خيارات الشحن

- الغد: يوم عمل واحد.
- خلال 3 أيام: 3 أيام عمل.
- خلال 5 أيام: 5 أيام عمل (شحن مجاني للطلبات التي تتجاوز 35 ريالًا).

## تكاليف الشحن

يتم احتساب تكاليف الشحن عند الدفع بناءً على خيار التوصيل المحدد والوجهة.

## تتبع الطلب

بمجرد شحن طلبكم، ستتلقون رقم تتبع عبر البريد الإلكتروني.

## للتواصل

لاستفسارات الشحن: ${info.contact.email}`,
  },
]

const translationBySlug = new Map(
  seededTranslations.map((entry) => [entry.slug, entry])
)

/**
 * Render the shipped legal/CMS pages in Arabic for Arabic shoppers unless an
 * admin has customised the page title or replaced its seeded content.
 */
export function getLocalizedWebPage(
  locale: string,
  page: { title: string; slug: string; content: string }
): LocalizedPage {
  if (!locale.toLowerCase().startsWith('ar')) {
    return { title: page.title, content: page.content }
  }
  const entry = translationBySlug.get(page.slug)
  if (!entry) return { title: page.title, content: page.content }
  const isSeeded =
    page.title.trim() === entry.englishTitle &&
    entry.markers.every((marker) => page.content.includes(marker))
  if (!isSeeded) return { title: page.title, content: page.content }
  return { title: entry.title, content: entry.content }
}
