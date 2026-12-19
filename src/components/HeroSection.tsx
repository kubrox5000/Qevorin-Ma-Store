import React from 'react';
import { ShoppingBag, Sparkles, ShieldCheck, Truck, Gift } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { localizeSettingText } from '../i18n/storefront';

export const HeroSection: React.FC = () => {
  const { settings, setSelectedCategory } = useStore();
  const { lang, isFr } = useLanguage();

  const handleShopNow = () => {
    setSelectedCategory('all');
    const el = document.getElementById('products-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleDiscoverLuxury = () => {
    setSelectedCategory('all');
    const el = document.getElementById('products-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const heroTitle = localizeSettingText(
    settings?.heroTitle,
    ['كل ما تحتاجه في مكان واحد'],
    'Tout ce dont vous avez besoin au même endroit',
    lang
  );
  const heroSubtitle = localizeSettingText(
    settings?.heroSubtitle,
    [
      'تشكيلة متكاملة من إكسسوارات السيارات الحديثة، مستلزمات المنزل العملية، وأحدث الإلكترونيات الذكية. دفع آمن عند الاستلام وتوصيل مجاني لجميع مدن المغرب.',
      'تشكيلة متكاملة من أرقى ساعات اليد الرجالية والنسائية، مع إكسسوارات راقية تمنحك الأناقة والتميز. دفع آمن عند الاستلام وتوصيل مجاني لجميع مدن المغرب.',
    ],
    'Une sélection complète d’accessoires auto, d’articles pour la maison et de produits électroniques modernes. Paiement sécurisé à la livraison et livraison gratuite partout au Maroc.',
    lang
  );
  const heroCtaText = localizeSettingText(settings?.heroCtaText, ['تسوق الآن'], 'Acheter maintenant', lang);
  const heroSecondaryText = localizeSettingText(
    settings?.heroSecondaryText,
    ['اكتشف مجموعتنا', 'اكتشف مجموعتنا الفاخرة'],
    'Découvrir notre sélection',
    lang
  );
  const heroBadge = localizeSettingText(
    settings?.heroBadge,
    ['توصيل مجاني لجميع أنحاء المغرب', 'التوصيل مجاني لجميع أنحاء المغرب'],
    'Livraison gratuite partout au Maroc',
    lang
  );

  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-[#f6f4ee] via-[#faf9f6] to-white border-b border-gray-200 py-7 sm:py-12 lg:py-20">
      {/* Background ambient lighting */}
      <div className="absolute top-0 right-1/4 w-72 sm:w-96 h-72 sm:h-96 bg-[#c5a869]/15 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute -bottom-10 left-10 w-64 sm:w-80 h-64 sm:h-80 bg-amber-500/10 rounded-full blur-2xl pointer-events-none"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-center">
          {/* Text Column */}
          <div className={`lg:col-span-7 min-w-0 space-y-4 sm:space-y-6 text-center ${isFr ? 'lg:text-left' : 'lg:text-right'}`}>
            {/* Top badge */}
            <div className="inline-flex items-center justify-center gap-1.5 sm:gap-2 max-w-full px-3 sm:px-4 py-1.5 rounded-full bg-white border border-[#c5a869]/50 text-[#996515] text-[10.5px] sm:text-xs font-bold shadow-xs leading-snug">
              <Sparkles className="w-3.5 h-3.5 text-[#b8860b] flex-shrink-0" />
              <span className="whitespace-normal break-words">
                {isFr
                  ? 'Qevorin Maroc : Auto, Maison & Électronique'
                  : 'متجر Qevorin لإكسسوارات السيارات والمنزل والإلكترونيات'}
              </span>
            </div>

            {/* Main Marketing Headline */}
            <h1 className="text-[26px] sm:text-5xl lg:text-6xl font-black tracking-tight text-gray-900 leading-[1.3] sm:leading-[1.25]">
              {heroTitle}
              <span className="block mt-1.5 sm:mt-2 gold-gradient-text font-serif italic text-xl sm:text-4xl lg:text-5xl leading-[1.35]">
                {isFr ? 'Qualité et innovation pour votre quotidien' : 'جودة وابتكار لراحتك اليومية'}
              </span>
            </h1>

            {/* Subtitle description */}
            <p className="text-[13px] sm:text-lg text-gray-600 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              {heroSubtitle}
            </p>

            {/* Quality & Warranty Badges */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center justify-center lg:justify-start gap-2 sm:gap-2.5 pt-1">
              <div className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-[#fefaf0] border border-[#c5a869]/60 text-[11px] sm:text-xs font-extrabold text-[#8a5a00] shadow-xs text-center">
                <ShieldCheck className="w-3.5 h-3.5 text-[#996515] flex-shrink-0" />
                <span>{isFr ? 'Certificat de garantie 1 an' : 'شهادة ضمان لمدة سنة عند الشراء'}</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-emerald-50 border border-emerald-300/80 text-[11px] sm:text-xs font-extrabold text-emerald-800 shadow-xs text-center">
                <Gift className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
                <span>{isFr ? 'Cadeau offert' : 'هدية مع كل طلب'}</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-white border border-gray-200 text-[11px] sm:text-xs font-semibold text-gray-800 shadow-xs text-center">
                <span className="w-1.5 h-1.5 rounded-full bg-[#c5a869] flex-shrink-0"></span>
                <span>{isFr ? 'Qualité garantie' : 'جودة مضمونة'}</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-white border border-gray-200 text-[11px] sm:text-xs font-semibold text-gray-800 shadow-xs text-center">
                <span className="w-1.5 h-1.5 rounded-full bg-[#c5a869] flex-shrink-0"></span>
                <span>{isFr ? 'Prix accessibles' : 'أسعار مناسبة'}</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-white border border-gray-200 text-[11px] sm:text-xs font-semibold text-gray-800 shadow-xs text-center">
                <span className="w-1.5 h-1.5 rounded-full bg-[#c5a869] flex-shrink-0"></span>
                <span>{isFr ? 'Auto • Maison • Tech' : 'سيارات • منزل • تقنية'}</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-2.5 sm:gap-4 pt-2 sm:pt-4">
              <button
                onClick={handleShopNow}
                className="flex items-center justify-center gap-2 px-7 py-3.5 sm:py-4 rounded-xl gold-gradient-bg text-black font-extrabold text-sm sm:text-base shadow-lg shadow-[#c5a869]/25 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-black" />
                <span>{heroCtaText}</span>
              </button>

              <button
                onClick={handleDiscoverLuxury}
                className="flex items-center justify-center gap-2 px-6 py-3 sm:py-4 rounded-xl bg-white hover:bg-gray-50 border border-gray-300 text-gray-800 font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer"
              >
                <span>{heroSecondaryText}</span>
                <span className="text-[#996515] text-base">{isFr ? '→' : '←'}</span>
              </button>
            </div>

            {/* COD & Warranty Certificate reassurance bar */}
            <div className={`flex flex-col gap-2 pt-3 sm:pt-4 text-[11.5px] sm:text-xs font-medium text-gray-600 border-t border-gray-200 ${isFr ? 'text-left' : 'text-right'}`}>
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  {isFr
                    ? 'Paiement à la livraison (COD) partout au Maroc : vérifiez votre produit avant de payer le moindre dirham.'
                    : 'الدفع عند الاستلام (COD) في كافة ربوع المغرب: افحص منتجك قبل أن تدفع درهماً واحداً.'}
                </span>
              </div>
              <div className="flex items-start gap-2 text-[#8a5a00] font-bold">
                <ShieldCheck className="w-4 h-4 text-[#996515] flex-shrink-0 mt-0.5" />
                <span>
                  {isFr
                    ? 'Pour chaque produit acheté sur notre site, vous recevez un certificat de garantie officiel d’un an.'
                    : 'عند شراء أي منتج من المتجر، يحصل الزبون على شهادة ضمان رسمية لمدة سنة كاملة.'}
                </span>
              </div>
              <div className="flex items-start gap-2 text-emerald-800 font-bold">
                <Gift className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
                <span>
                  {isFr
                    ? 'Cadeau spécial offert : pour l’achat de n’importe quel produit, vous recevez un cadeau gratuit avec votre commande.'
                    : 'هدية خاصة عند الشراء: عند شراء أي منتج من المتجر، سوف يحصل الزبون على هدية مجانية مميزة مرفقة مع الطلب.'}
                </span>
              </div>
            </div>
          </div>

          {/* Visual Column */}
          <div className="lg:col-span-5 relative min-w-0">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              <div className="absolute inset-0 -m-3 sm:-m-4 rounded-3xl bg-gradient-to-tr from-[#c5a869]/20 via-transparent to-amber-200/20 blur-xl pointer-events-none"></div>

              <div className="relative rounded-2xl overflow-hidden border border-gray-200 shadow-2xl bg-white">
                <img
                  src={settings?.heroImage || '/assets/qevorin_hero.jpg'}
                  alt={isFr ? 'Collection Auto, Maison et Électronique Qevorin' : 'تشكيلة Qevorin لإكسسوارات السيارات ومستلزمات المنزل والإلكترونيات'}
                  fetchPriority="high"
                  decoding="async"
                  className="w-full h-60 sm:h-96 lg:h-[460px] object-cover hover:scale-105 transition-transform duration-700"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10"></div>

                {/* Floating Free Delivery Morocco Badge */}
                <div className="absolute bottom-3 right-3 left-3 sm:bottom-4 sm:right-4 sm:left-4 p-2.5 sm:p-3.5 rounded-xl bg-white/95 backdrop-blur-md border border-[#c5a869]/50 shadow-2xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg gold-gradient-bg flex items-center justify-center text-black font-black flex-shrink-0">
                      <Truck className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div className={`min-w-0 ${isFr ? 'text-left' : 'text-right'}`}>
                      <div className="text-gray-900 font-bold text-xs sm:text-sm leading-tight truncate">{heroBadge}</div>
                      <div className="text-[#996515] text-[10.5px] sm:text-xs font-semibold leading-tight mt-0.5 truncate">
                        {isFr
                          ? 'Livraison rapide sous 24 à 48h jusqu’à votre porte'
                          : 'توصيل سريع خلال 24 - 48 ساعة حتى باب بيتك'}
                      </div>
                    </div>
                  </div>
                  <span className="hidden sm:inline-block text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-300 px-2 py-1 rounded flex-shrink-0">
                    0 DH
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
