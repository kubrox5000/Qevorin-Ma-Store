import React, { useState } from 'react';
import {
  Truck,
  ShieldCheck,
  Phone,
  Mail,
  MapPin,
  MessageCircle,
  Clock,
  ChevronDown,
  HelpCircle,
  Award,
  Search,
  CheckCircle2,
  Instagram,
  Facebook,
  Youtube,
  Package,
  Banknote,
  Lock,
  Zap,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { localizeFaqItem } from '../i18n/storefront';
import { buildWhatsAppUrl, buildTelHref, sanitizePhoneText } from '../utils/constants';

export const Footer: React.FC = () => {
  const {
    settings,
    setActivePolicyModal,
    setSelectedCategory,
    setActiveProductId,
    setIsTrackingOpen,
    setIsWarrantyCheckOpen,
  } = useStore();
  const { lang, isFr } = useLanguage();

  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  const toggleFaq = (id: string) => {
    setOpenFaqId(openFaqId === id ? null : id);
  };

  const handleCategoryClick = (cat: string) => {
    setActiveProductId(null);
    setSelectedCategory(cat);
    window.setTimeout(() => {
      const el = document.getElementById('products-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }, 50);
  };

  const handleGoHome = () => {
    setActiveProductId(null);
    setSelectedCategory('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentYear = new Date().getFullYear();

  const moroccanCitiesDisplay = isFr
    ? [
        'Casablanca',
        'Rabat',
        'Marrakech',
        'Tanger',
        'Fès',
        'Agadir',
        'Meknès',
        'Oujda',
        'Kénitra',
        'Tétouan',
        'Témara',
        'Laâyoune',
        'Dakhla',
        'Nador',
        'El Jadida',
        'Safi',
        'Béni Mellal',
      ]
    : [
        'الدار البيضاء',
        'الرباط',
        'مراكش',
        'طنجة',
        'فاس',
        'أكادير',
        'مكناس',
        'وجدة',
        'القنيطرة',
        'تطوان',
        'تمارة',
        'العيون',
        'الداخلة',
        'الناظور',
        'الجديدة',
        'آسفي',
        'بني ملال',
      ];

  return (
    <footer
      className={`bg-white text-gray-700 border-t border-gray-200 selection:bg-[#c5a869] selection:text-black ${
        isFr ? 'text-left' : 'text-right'
      }`}
    >
      {/* 2. Moroccan Guarantee Pillars */}
      <div className="border-b border-gray-200 py-8 px-4 bg-[#fafbfc]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white border border-gray-200 hover:border-[#c5a869]/60 shadow-2xs transition group">
            <div className="w-11 h-11 rounded-xl bg-[#fefaf0] border border-[#c5a869]/35 flex items-center justify-center text-[#996515] flex-shrink-0 group-hover:scale-110 transition-transform">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-gray-900">
                {isFr ? 'Paiement à la livraison (COD)' : 'الدفع عند الاستلام (COD)'}
              </h4>
              <p className="text-xs text-gray-600 leading-relaxed">
                {isFr
                  ? 'Aucun paiement à l’avance, réglez en espèces à la réception'
                  : 'لا تدفع أي مبلغ مسبقاً، الدفع نقداً عند استلام'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white border border-gray-200 hover:border-[#c5a869]/60 shadow-2xs transition group">
            <div className="w-11 h-11 rounded-xl bg-[#fefaf0] border border-[#c5a869]/35 flex items-center justify-center text-[#996515] flex-shrink-0 group-hover:scale-110 transition-transform">
              <Truck className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-gray-900">
                {isFr ? 'Livraison gratuite partout 🇲🇦' : 'توصيل مجاني لجميع المدن 🇲🇦'}
              </h4>
              <p className="text-xs text-gray-600 leading-relaxed">
                {isFr
                  ? 'Expédition rapide en 24 à 48h jusqu’à votre domicile ou bureau.'
                  : 'شحن سريع خلال 24 إلى 48 ساعة حتى باب منزلك أو مكان عملك.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white border border-gray-200 hover:border-[#c5a869]/60 shadow-2xs transition group">
            <div className="w-11 h-11 rounded-xl bg-[#fefaf0] border border-[#c5a869]/35 flex items-center justify-center text-[#996515] flex-shrink-0 group-hover:scale-110 transition-transform">
              <Package className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-gray-900">
                {isFr ? 'Vérification avant paiement' : 'معاينة الطرد قبل الدفع'}
              </h4>
              <p className="text-xs text-gray-600 leading-relaxed">
                {isFr
                  ? 'Ouvrez et vérifiez votre colis devant le livreur avant de payer.'
                  : 'يحق لك فتح الطرد وفحص جودة ومواصفات بحضور الموزع.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white border border-gray-200 hover:border-[#c5a869]/60 shadow-2xs transition group">
            <div className="w-11 h-11 rounded-xl bg-[#fefaf0] border border-[#c5a869]/35 flex items-center justify-center text-[#996515] flex-shrink-0 group-hover:scale-110 transition-transform">
              <Award className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-gray-900">
                {isFr ? 'Garantie officielle 1 an' : 'ضمان رسمي لمدة سنة'}
              </h4>
              <p className="text-xs text-gray-600 leading-relaxed">
                {isFr
                  ? 'Tous nos produits incluent une garantie officielle d’un an.'
                  : 'جميع منتوجات تتضمن ضمان رسمي لمدة سنة'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Moroccan Cities Ribbon */}
      <div className="border-b border-gray-200 py-4 px-4 bg-gray-50 text-xs">
        <div
          className={`max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-center ${
            isFr ? 'md:text-left' : 'md:text-right'
          }`}
        >
          <div className="flex items-center gap-2 text-gray-900 font-bold flex-shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <Truck className="w-4 h-4 text-[#996515]" />
            <span>
              {isFr
                ? 'Livraison dans tout le Royaume du Maroc 🇲🇦 :'
                : 'تغطية شحن شاملة لكافة المدن والقرى المغربية 🇲🇦:'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-gray-600">
            {moroccanCitiesDisplay.map((cityLabel, idx) => (
              <React.Fragment key={cityLabel}>
                <span className="text-gray-800 hover:text-[#996515] transition cursor-default">{cityLabel}</span>
                {idx < moroccanCitiesDisplay.length - 1 && <span className="text-gray-300">•</span>}
              </React.Fragment>
            ))}
            <span className="text-gray-300">•</span>
            <span className="text-[#996515] font-semibold">
              {isFr ? '+ Toutes les régions du Royaume' : '+ جميع عمالات وأقاليم المملكة'}
            </span>
          </div>
        </div>
      </div>

      {/* 4. FAQ Section */}
      {settings?.faqs && settings.faqs.length > 0 && (
        <div className="max-w-4xl mx-auto px-4 py-14 border-b border-gray-200">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fefaf0] border border-[#c5a869]/35 text-xs text-[#996515] font-semibold mb-3">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{isFr ? 'Réponses claires et rapides' : 'إجابات واضحة وسريعة'}</span>
            </div>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-gray-900">
              {isFr ? 'Questions fréquentes de nos clients' : 'الأسئلة الأكثر تداولاً من زبائننا'}
            </h3>
            <p className="text-xs text-gray-600 mt-2">
              {isFr
                ? 'Tout savoir sur la commande, les délais de livraison et le paiement à la réception'
                : 'كل ما تود معرفته عن طريقة الطلب، مدة التوصيل، والدفع عند الاستلام'}
            </p>
          </div>

          <div className="space-y-3">
            {settings.faqs.map((faqRaw, idx) => {
              const faq = localizeFaqItem(faqRaw, idx, lang);
              const isOpen = openFaqId === faq.id;
              return (
                <div
                  key={faq.id}
                  className="rounded-2xl bg-white border border-gray-200 hover:border-[#c5a869]/60 transition overflow-hidden shadow-2xs"
                >
                  <button
                    onClick={() => toggleFaq(faq.id)}
                    className={`w-full p-4 flex items-center justify-between gap-4 font-bold text-xs sm:text-sm text-gray-900 hover:text-[#8a5a00] cursor-pointer transition ${
                      isFr ? 'text-left' : 'text-right'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#c5a869]" />
                      <span>{faq.question}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#996515] transition-transform duration-200 flex-shrink-0 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5 pt-3 text-xs text-gray-600 leading-relaxed border-t border-gray-100 bg-gray-50/70 animate-in fade-in duration-200">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Main Footer Columns (4 Columns) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 bg-white">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Column 1: Brand & Identity */}
          <div className="space-y-5">
            <button
              onClick={handleGoHome}
              className={`text-2xl font-extrabold tracking-[0.02em] text-gray-900 flex items-center gap-2.5 group cursor-pointer ${
                isFr ? 'text-left' : 'text-right'
              }`}
            >
              <img
                src="/assets/qevorin_icon.png"
                alt="Qevorin Logo"
                loading="lazy"
                decoding="async"
                className="w-10 h-10 rounded-xl object-cover ring-1 ring-[#c5a869]/45 shadow-md flex-shrink-0 group-hover:scale-105 transition-transform"
              />
              <span>Qevorin</span>
            </button>

            <p className="text-xs text-gray-600 leading-relaxed">
              {isFr
                ? 'La boutique marocaine spécialisée dans les accessoires auto, les articles pour la maison et les produits électroniques modernes. Nous sélectionnons des produits fiables et pratiques avec paiement à la livraison partout au Maroc.'
                : 'المتجر المغربي المتخصص في بيع إكسسوارات السيارات، مستلزمات المنزل، والإلكترونيات الحديثة. نحرص على انتقاء أفضل المنتجات العملية ذات الجودة العالية لنمنحك تجربة تسوق مريحة وآمنة عبر الدفع عند الاستلام.'}
            </p>

            <div className="space-y-3 pt-1">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#fefaf0] border border-[#c5a869]/40 text-xs text-[#8a5a00] font-semibold">
                <span>{isFr ? '🇲🇦 Boutique e-commerce marocaine 100% fiable' : '🇲🇦 متجر إلكتروني مغربي موثوق 100%'}</span>
              </div>

              {/* Social media links */}
              {(() => {
                const safeSocialUrl = (url?: string, fallback?: string) => {
                  const clean = String(url || '').trim();
                  if (!clean) return fallback || '#';
                  if (/^https?:\/\//i.test(clean)) return clean;
                  if (clean.startsWith('//')) return `https:${clean}`;
                  return `https://${clean.replace(/^\/+/, '')}`;
                };
                return (
                  <div className="flex items-center gap-2 pt-1">
                    <a
                      href={buildWhatsAppUrl(
                        settings?.whatsappNumber || settings?.socialLinks?.whatsapp,
                        isFr
                          ? 'Bonjour, je souhaite contacter le service client Qevorin.'
                          : 'السلام عليكم، أريد التواصل مع خدمة العملاء في متجر Qevorin'
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="WhatsApp"
                      className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 flex items-center justify-center transition shadow-2xs"
                      title={isFr ? 'Contacter sur WhatsApp' : 'تواصل عبر واتساب'}
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>

                    <a
                      href={safeSocialUrl(settings?.socialLinks?.instagram, 'https://instagram.com/qevorin.ma')}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram"
                      className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 hover:text-[#996515] hover:border-[#c5a869] hover:bg-[#fefaf0] flex items-center justify-center transition shadow-2xs"
                      title="Instagram"
                    >
                      <Instagram className="w-4 h-4" />
                    </a>

                    <a
                      href={safeSocialUrl(settings?.socialLinks?.facebook, 'https://facebook.com/qevorin.ma')}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook"
                      className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 hover:text-[#996515] hover:border-[#c5a869] hover:bg-[#fefaf0] flex items-center justify-center transition shadow-2xs"
                      title="Facebook"
                    >
                      <Facebook className="w-4 h-4" />
                    </a>

                    <a
                      href={safeSocialUrl(settings?.socialLinks?.tiktok, 'https://tiktok.com/@qevorin.ma')}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="TikTok"
                      className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 hover:text-[#996515] hover:border-[#c5a869] hover:bg-[#fefaf0] flex items-center justify-center transition shadow-2xs"
                      title="TikTok"
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.81 4.48 6.26 6.26 0 0 0 1.9-4.48V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-.9-.07z" />
                      </svg>
                    </a>

                    <a
                      href={safeSocialUrl(settings?.socialLinks?.youtube, 'https://youtube.com/@qevorin')}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="YouTube"
                      className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 hover:text-[#996515] hover:border-[#c5a869] hover:bg-[#fefaf0] flex items-center justify-center transition shadow-2xs"
                      title="YouTube"
                    >
                      <Youtube className="w-4 h-4" />
                    </a>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Column 2: Navigation & Quick Links */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-gray-900 tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-sm bg-[#c5a869]" />
              <span>{isFr ? 'Liens rapides' : 'روابط سريعة'}</span>
            </h4>
            <ul className="space-y-2.5 text-xs text-gray-600">
              <li>
                <button
                  onClick={handleGoHome}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Accueil' : 'الصفحة الرئيسية'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleCategoryClick('all')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Tous nos produits' : 'جميع المنتجات والإكسسوارات'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleCategoryClick('automotive')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Accessoires Auto' : 'إكسسوارات السيارات'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleCategoryClick('home-kitchen')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Accessoires Maison' : 'مستلزمات المنزل'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleCategoryClick('electronics')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Électronique & Appareils intelligents' : 'الإلكترونيات والأجهزة الذكية'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleCategoryClick('accessories')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Gadgets & Organisation (Auto & Maison)' : 'إكسسوارات ذكية ومنظمات'}</span>
                </button>
              </li>
              <li className="pt-2 space-y-2">
                <button
                  onClick={() => setIsTrackingOpen(true)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#fefaf0] border border-[#c5a869]/50 text-[#8a5a00] hover:bg-[#c5a869]/15 text-xs font-bold transition cursor-pointer w-full shadow-2xs"
                >
                  <Search className="w-3.5 h-3.5 text-[#996515]" />
                  <span>{isFr ? 'Suivre votre commande au Maroc 🚚' : 'تتبع حالة طلبيتك بالمغرب 🚚'}</span>
                </button>
                <button
                  onClick={() => setIsWarrantyCheckOpen(true)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-bold transition cursor-pointer w-full shadow-2xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isFr ? 'Vérifier votre certificat de garantie' : 'تحقق من شهادة الضمان الرسمية'}</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Customer Care & Policies */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-gray-900 tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-sm bg-[#c5a869]" />
              <span>{isFr ? 'Informations & Politiques' : 'معلومات مهمة وسياسات'}</span>
            </h4>
            <ul className="space-y-2.5 text-xs text-gray-600">
              <li>
                <button
                  onClick={() => setActivePolicyModal('shipping')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Politique de livraison gratuite' : 'سياسة التوصيل والشحن المجاني'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => setActivePolicyModal('returns')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Échanges et retours (7 jours)' : 'سياسة الاستبدال والإرجاع (7 أيام)'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => setActivePolicyModal('warranty')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Certificat de garantie officiel (1 an)' : 'شهادة الضمان الرسمي المعتمد (سنة واحدة)'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => setActivePolicyModal('privacy')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Politique de confidentialité' : 'سياسة الخصوصية وحماية بيانات الزبائن'}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => setActivePolicyModal('terms')}
                  className="hover:text-[#996515] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#c5a869] font-bold">›</span>
                  <span>{isFr ? 'Conditions générales d’utilisation' : 'شروط الاستخدام وأحكام الطلب'}</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact & Direct Support */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-gray-900 tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-sm bg-[#c5a869]" />
              <span>{isFr ? 'Contacter le service client' : 'تواصل مع خدمة العملاء'}</span>
            </h4>
            <div className="space-y-3 text-xs">
              <a
                href={buildTelHref(settings?.contactPhone)}
                className="flex items-center gap-3 p-2.5 rounded-xl bg-gray-50 border border-gray-200 hover:border-[#c5a869]/60 hover:bg-[#fefaf0] transition group shadow-2xs"
                dir="ltr"
              >
                <div className="w-8 h-8 rounded-lg bg-[#fefaf0] border border-[#c5a869]/35 flex items-center justify-center text-[#996515] group-hover:scale-105 transition-transform flex-shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div className={`flex-1 ${isFr ? 'text-left' : 'text-right'}`}>
                  <span className="text-[10px] text-gray-500 block">
                    {isFr ? 'Appel téléphonique direct' : 'اتصال هاتفي مباشر'}
                  </span>
                  <span className="font-bold text-gray-900 font-mono" dir="ltr">
                    {sanitizePhoneText(settings?.contactPhone) || '+212 6 12 34 56 78'}
                  </span>
                </div>
              </a>

              <a
                href={buildWhatsAppUrl(
                  settings?.whatsappNumber,
                  isFr
                    ? 'Bonjour, je souhaite obtenir des informations sur les accessoires auto, articles maison et produits électroniques Qevorin.'
                    : 'السلام عليكم، أريد الاستفسار عن إكسسوارات السيارات ومستلزمات المنزل والإلكترونيات في متجر Qevorin'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 text-emerald-900 transition group shadow-2xs"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700 group-hover:scale-105 transition-transform flex-shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <span className="text-[10px] text-emerald-700 block">
                    {isFr ? 'Réponse rapide 24h/24' : 'رد فوري على مدار الساعة'}
                  </span>
                  <span className="font-bold">
                    {isFr ? 'Discussion WhatsApp directe 💬' : 'محادثة واتساب مباشرة 💬'}
                  </span>
                </div>
              </a>

              <div className="flex items-start gap-2.5 text-gray-600 pt-1">
                <Mail className="w-4 h-4 text-[#996515] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[11px] text-gray-500">
                    {isFr ? 'E-mail officiel :' : 'البريد الإلكتروني الرسمي:'}
                  </span>
                  <a
                    href={`mailto:${settings?.contactEmail || 'contact@qevorin.ma'}`}
                    className="text-gray-800 hover:text-[#996515] transition font-mono text-[11px] underline underline-offset-2"
                  >
                    {settings?.contactEmail || 'contact@qevorin.ma'}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-2.5 text-gray-600">
                <MapPin className="w-4 h-4 text-[#996515] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[11px] text-gray-500">
                    {isFr ? 'Siège social & entrepôt :' : 'المقر الرئيسي ومستودع الشحن:'}
                  </span>
                  <span className="text-gray-800">
                    {isFr ? 'Casablanca, Royaume du Maroc 🇲🇦' : 'الدار البيضاء، المملكة المغربية 🇲🇦'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5 text-gray-600">
                <Clock className="w-4 h-4 text-[#996515] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[11px] text-gray-500">
                    {isFr ? 'Horaires d’ouverture :' : 'أوقات العمل والتأكيد:'}
                  </span>
                  <span className="text-gray-800">
                    {isFr ? 'Lundi - Samedi : 09h00 - 20h00' : 'الإثنين - السبت: 09:00 ص - 08:00 م'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Moroccan Logistics & Trust Payment Badges */}
      <div className="border-t border-gray-200 py-6 px-4 bg-[#fafbfc]">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-4 text-xs text-gray-600">
          {/* Certified Payment Method Card */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 w-full lg:w-auto">
            <span className="text-gray-700 font-medium whitespace-nowrap flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#996515] flex-shrink-0" />
              <span>{isFr ? 'Paiement & livraison agréés :' : 'طريقة الدفع والشحن المعتمدة:'}</span>
            </span>

            <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-[#c5a869]/50 shadow-2xs max-w-full">
              <span className="w-6 h-6 rounded-lg bg-[#fefaf0] border border-[#c5a869]/35 text-[#996515] flex items-center justify-center flex-shrink-0">
                <Banknote className="w-3.5 h-3.5" />
              </span>
              <span className="text-gray-900 font-bold text-xs whitespace-nowrap">
                {isFr ? 'Paiement en espèces à la livraison' : 'الدفع نقداً عند الاستلام'}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#fefaf0] border border-[#c5a869]/40 text-[#8a5a00] font-mono font-extrabold text-[10px] tracking-wider flex-shrink-0">
                COD
              </span>
            </div>
          </div>

          {/* Logistics Partners & Guarantees */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
            <span className="px-2.5 py-1.5 rounded-lg bg-[#fefaf0] border border-[#c5a869]/45 text-[#8a5a00] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
              <Zap className="w-3 h-3 text-[#996515]" />
              <span>Qevorin Express</span>
            </span>
            <span className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Package className="w-3 h-3 text-gray-500" />
              <span>Ozon Express</span>
            </span>
            <span className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Truck className="w-3 h-3 text-gray-500" />
              <span>Ameex.ma</span>
            </span>
            <span className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Truck className="w-3 h-3 text-gray-500" />
              <span>Amana Express</span>
            </span>
            <span className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Package className="w-3 h-3 text-gray-500" />
              <span>CTM Messagerie</span>
            </span>
            <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 font-medium inline-flex items-center gap-1.5 whitespace-nowrap">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>{isFr ? 'Échange gratuit garanti' : 'ضمان استبدال مجاني'}</span>
            </span>
            <span className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Lock className="w-3 h-3 text-[#996515]" />
              <span>{isFr ? 'Données 100% protégées' : '100% حماية البيانات'}</span>
            </span>
          </div>
        </div>
      </div>

      {/* 7. Bottom Copyright Bar */}
      <div className="border-t border-gray-200 py-5 px-4 bg-gray-50 text-xs">
        <div
          className={`max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center ${
            isFr ? 'sm:text-left' : 'sm:text-right'
          }`}
        >
          <p className="text-gray-600">
            {isFr ? (
              <>
                Tous droits réservés &copy; {currentYear} <strong className="text-gray-900 font-serif">Qevorin</strong> Maroc — Accessoires Auto, Maison & Électronique.
              </>
            ) : (
              <>
                جميع الحقوق محفوظة &copy; {currentYear} متجر <strong className="text-gray-900 font-serif">Qevorin</strong> المغربي لإكسسوارات السيارات والمنزل والإلكترونيات.
              </>
            )}
          </p>

          <p className="text-gray-600 flex items-center justify-center sm:justify-end gap-1.5">
            <span>
              {isFr
                ? 'Conçu avec soin pour équiper votre voiture, votre maison et votre quotidien au Maroc 🇲🇦'
                : 'صُنع بعناية لتوفير أفضل إكسسوارات السيارات ومستلزمات المنزل والإلكترونيات في المغرب 🇲🇦'}
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
};
