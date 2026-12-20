import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShieldCheck,
  Truck,
  RotateCcw,
  Zap,
  Play,
  Maximize2,
  CheckCircle2,
  Clock,
  Sparkles,
  MessageCircle,
  Share2,
  ArrowRight,
  ArrowLeft,
  Check,
  Gift,
  Pencil,
  Trash2,
  Plus,
  Loader2,
  X,
  Film,
  Images,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { Product, WatchVideo } from '../types';
import {
  formatPrice,
  getProductColors,
  calculateTierOffers,
  getBundlePriceForQuantity,
  buildWhatsAppUrl,
} from '../utils/constants';
import { trackPixelViewContent } from '../utils/trackingPixels';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import {
  translateColorName,
  localizeTierBadge,
  localizeProductFeature,
  translateProductSubtitle,
  translateProductDescription,
} from '../i18n/storefront';
import { VideoUploader } from './VideoUploader';
import { getYouTubeEmbedUrl } from '../utils/videoStorage';

interface ProductDetailPageProps {
  product: Product;
  onBack: () => void;
}

const ProductVideoPlayer: React.FC<{
  vid: WatchVideo;
  fallbackTitle: string;
  isFr?: boolean;
}> = ({ vid, fallbackTitle, isFr = false }) => {
  const youtubeEmbed = getYouTubeEmbedUrl(vid.url);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [vid.url]);

  const isVertical = vid.aspect === '9:16';

  return (
    <div className="relative w-full bg-black flex items-center justify-center overflow-hidden">
      <div
        className={
          isVertical
            ? 'relative aspect-[9/16] w-full max-w-[300px] sm:max-w-[320px] max-h-[500px] mx-auto bg-black'
            : 'relative aspect-video w-full bg-black'
        }
      >
        {youtubeEmbed ? (
          <iframe
            src={youtubeEmbed}
            title={vid.title || fallbackTitle}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        ) : hasError ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-5 text-center bg-[#11131a] text-gray-200">
            <Film className="w-8 h-8 text-[#c5a869] opacity-80" />
            <p className="text-xs font-bold leading-relaxed">
              {isFr
                ? 'Impossible de lire cette vidéo. Veuillez la re-téléverser.'
                : 'تعذّر تشغيل هذا الفيديو (الملف تالف أو غير مكتمل). يرجى إعادة رفعه من لوحة التحكم.'}
            </p>
          </div>
        ) : (
          <video
            key={vid.url}
            src={vid.url}
            poster={vid.poster || undefined}
            controls
            playsInline
            preload="metadata"
            onError={() => setHasError(true)}
            className={`w-full h-full ${isVertical ? 'object-contain' : 'object-cover'}`}
          />
        )}
      </div>
    </div>
  );
};

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ product, onBack }) => {
  const { setCheckoutProduct, settings, categories, showToast, isAdmin, updateProduct } = useStore();
  const { lang, isFr } = useLanguage();

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [multiColors, setMultiColors] = useState<string[]>([]);
  const [isZoomed, setIsZoomed] = useState(false);
  const [stripLightboxIndex, setStripLightboxIndex] = useState<number | null>(null);
  const imageStripRef = useRef<HTMLDivElement | null>(null);

  // Admin inline exclusive features management
  const [editingFeatureIdx, setEditingFeatureIdx] = useState<number | null>(null);
  const [editingFeatureValue, setEditingFeatureValue] = useState('');
  const [isAddingFeature, setIsAddingFeature] = useState(false);
  const [newFeatureValue, setNewFeatureValue] = useState('');
  const [isSavingFeature, setIsSavingFeature] = useState(false);
  const [deletingFeatureIdx, setDeletingFeatureIdx] = useState<number | null>(null);

  // Admin inline product videos management
  const [isManagingVideos, setIsManagingVideos] = useState(false);
  const [draftVideos, setDraftVideos] = useState<WatchVideo[]>(() =>
    Array.isArray(product.videos) ? product.videos : []
  );
  const [isSavingVideos, setIsSavingVideos] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [deletingVideoIdx, setDeletingVideoIdx] = useState<number | null>(null);

  const productColors = useMemo(() => getProductColors(product), [product]);
  const activeColor = productColors[selectedColorIndex] || productColors[0];

  useEffect(() => {
    trackPixelViewContent(product);
    setIsManagingVideos(false);
    setStripLightboxIndex(null);
    setDraftVideos(Array.isArray(product.videos) ? product.videos : []);
  }, [product.id]);

  const productImages = useMemo(
    () => (Array.isArray(product.images) ? product.images.filter(Boolean) : []),
    [product.images]
  );

  useEffect(() => {
    if (stripLightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStripLightboxIndex(null);
      } else if (e.key === 'ArrowRight' && productImages.length > 1) {
        setStripLightboxIndex((prev) => {
          if (prev === null) return null;
          return isFr
            ? (prev + 1) % productImages.length
            : (prev - 1 + productImages.length) % productImages.length;
        });
      } else if (e.key === 'ArrowLeft' && productImages.length > 1) {
        setStripLightboxIndex((prev) => {
          if (prev === null) return null;
          return isFr
            ? (prev - 1 + productImages.length) % productImages.length
            : (prev + 1) % productImages.length;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stripLightboxIndex, productImages.length, isFr]);

  const scrollImageStrip = (direction: 'prev' | 'next') => {
    const el = imageStripRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.75));
    const delta = isFr
      ? direction === 'next' ? step : -step
      : direction === 'next' ? -step : step;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleOpenVideoManager = () => {
    setDraftVideos(Array.isArray(product.videos) ? product.videos : []);
    setIsManagingVideos(true);
  };

  const handleSaveVideos = async () => {
    if (isSavingVideos || isUploadingVideo) return;
    setIsSavingVideos(true);
    try {
      const res = await updateProduct(product.id, { videos: draftVideos });
      if (res.ok) {
        setIsManagingVideos(false);
        showToast(
          isFr
            ? 'Vidéos du produit enregistrées avec succès'
            : 'تم حفظ فيديوهات المنتج بنجاح',
          'success'
        );
      } else {
        showToast(
          isFr
            ? 'Impossible d’enregistrer les vidéos'
            : 'تعذر حفظ الفيديوهات، يرجى المحاولة مجدداً',
          'error'
        );
      }
    } finally {
      setIsSavingVideos(false);
    }
  };

  const handleQuickDeleteVideo = async (idx: number) => {
    if (deletingVideoIdx !== null || isSavingVideos) return;
    setDeletingVideoIdx(idx);
    try {
      const current = Array.isArray(product.videos) ? product.videos : [];
      const next = current.filter((_, i) => i !== idx);
      const res = await updateProduct(product.id, { videos: next });
      if (res.ok) {
        showToast(
          isFr ? 'Vidéo supprimée' : 'تم حذف الفيديو بنجاح',
          'success'
        );
      } else {
        showToast(
          isFr ? 'Erreur lors de la suppression' : 'تعذر حذف الفيديو',
          'error'
        );
      }
    } finally {
      setDeletingVideoIdx(null);
    }
  };

  // Sync multiColors when quantity or color changes
  useEffect(() => {
    if (productColors.length === 0) {
      setMultiColors([]);
      return;
    }
    const defaultColor = activeColor?.name || productColors[0]?.name || 'افتراضي';
    setMultiColors((prev) => {
      const updated = [...prev];
      for (let i = updated.length; i < quantity; i++) {
        const nextColor = productColors[i % productColors.length]?.name || defaultColor;
        updated.push(nextColor);
      }
      return updated.slice(0, quantity);
    });
  }, [quantity, activeColor, productColors]);

  // When color changes, if it maps to an image index, change the active image
  const handleColorChange = (index: number) => {
    setSelectedColorIndex(index);
    const color = productColors[index];
    if (color && typeof color.imageIndex === 'number' && product.images[color.imageIndex]) {
      setActiveImageIndex(color.imageIndex);
    }
    if (color) {
      setMultiColors((prev) => {
        const updated = [...prev];
        if (updated.length > 0) updated[0] = color.name;
        return updated;
      });
    }
  };

  const handleInstantBuy = () => {
    if (productColors.length === 0) {
      setCheckoutProduct({
        product,
        color: 'افتراضي',
        quantity,
        selectedColors: [],
      });
      return;
    }

    const defaultColor = activeColor ? activeColor.name : productColors[0]?.name || 'افتراضي';
    const finalColors = quantity > 1
      ? Array.from({ length: quantity }, (_, i) => multiColors[i] || productColors[i % productColors.length]?.name || defaultColor)
      : [defaultColor];

    const allSame = finalColors.length > 1 && finalColors.every((c) => c === finalColors[0]);

    const formattedColor = quantity > 1
      ? (allSame
          ? `${translateColorName(finalColors[0], lang)} (${quantity} ${isFr ? 'pièces' : 'قطع'})`
          : finalColors.map((c, i) => `${isFr ? 'Pièce' : 'قطعة'} ${i + 1}: ${translateColorName(c, lang)}`).join(' + '))
      : translateColorName(defaultColor, lang);

    setCheckoutProduct({
      product,
      color: formattedColor,
      quantity,
      selectedColors: finalColors,
    });
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: product.name,
        text: isFr
          ? `${product.name} - Boutique Qevorin Maroc`
          : `${product.name} - متجر Qevorin المغربي`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      showToast(
        isFr ? 'Lien du produit copié pour le partage' : 'تم نسخ رابط المنتج لمشاركته',
        'info'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fb] text-gray-900 pb-24 overflow-x-clip">
      {/* Breadcrumbs Navigation */}
      <div className="bg-white border-b border-gray-200 py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap">
            <button
              onClick={onBack}
              className="hover:text-black flex items-center gap-1 text-[#996515] font-bold"
            >
              {isFr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
              <span>{isFr ? 'Accueil' : 'الرئيسية'}</span>
            </button>
            <span>/</span>
            <span>
              {(() => {
                const matchedCat = categories?.find((c) => c.id === product.category);
                if (matchedCat) {
                  return isFr ? matchedCat.nameFr || matchedCat.name : matchedCat.name;
                }
                return product.category;
              })()}
            </span>
            <span>/</span>
            <span className="text-gray-900 font-bold truncate max-w-xs">{product.name}</span>
          </div>

          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs transition"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isFr ? 'Partager' : 'مشاركة'}</span>
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-16">
        {/* ================= SECTION 1 & 2: PRIMARY INFO & PHOTO GALLERY ================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* Gallery Column */}
          <div className="lg:col-span-7 min-w-0 space-y-4">
            {/* Main Stage Image with Zoom */}
            <div
              className="relative w-full aspect-square sm:aspect-[4/3] lg:aspect-square rounded-2xl bg-white border border-gray-200 overflow-hidden group shadow-md flex items-center justify-center p-4 cursor-zoom-in"
              onClick={() => setIsZoomed(!isZoomed)}
            >
              <img
                src={product.images[activeImageIndex] || product.images[0]}
                alt={product.name}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/assets/qevorin_hero.jpg';
                }}
                className={`w-full h-full object-contain rounded-xl transition-all duration-300 ${
                  isZoomed ? 'scale-150' : 'group-hover:scale-105'
                }`}
              />

              {/* Floating badges */}
              <div className={`absolute top-4 flex flex-col gap-2 ${isFr ? 'left-4' : 'right-4'}`}>
                {product.discountPercent > 0 && (
                  <span className="px-3 py-1 rounded-full bg-rose-600 text-white font-black text-xs shadow-md">
                    {isFr ? `-${product.discountPercent}%` : `خصم ${product.discountPercent}%`}
                  </span>
                )}
                {product.isNew && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#c5a869] text-black font-extrabold text-[11px] shadow">
                    {isFr ? 'Nouveau modèle' : 'موديل حديث'}
                  </span>
                )}
              </div>

              <div
                className={`absolute bottom-4 p-2 rounded-xl bg-white/90 backdrop-blur-md text-gray-800 text-xs border border-gray-200 flex items-center gap-1.5 shadow-sm ${
                  isFr ? 'right-4' : 'left-4'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#b8860b]" />
                <span>{isFr ? 'Cliquez pour zoomer' : 'اضغط للتكبير والتفاصيل'}</span>
              </div>
            </div>

            {/* Thumbnails Row */}
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setActiveImageIndex(idx);
                    setIsZoomed(false);
                  }}
                  className={`relative aspect-square rounded-xl bg-white overflow-hidden border-2 transition-all p-1 ${
                    activeImageIndex === idx
                      ? 'border-[#c5a869] ring-2 ring-[#c5a869]/30 scale-105 shadow-sm'
                      : 'border-gray-200 hover:border-gray-300 opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img}
                    alt={`زاوية ${idx + 1}`}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/assets/qevorin_hero.jpg';
                    }}
                    className="w-full h-full object-cover rounded-lg"
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Product Primary Details Column */}
          <div className={`lg:col-span-5 min-w-0 space-y-6 ${isFr ? 'text-left' : 'text-right'}`}>
            {/* Title */}
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-gray-900 leading-tight">
                {product.name}
              </h1>

              {(() => {
                const subtitleText = product.subtitle
                  ? translateProductSubtitle(product.subtitle, lang)
                  : '';
                return subtitleText ? (
                  <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                    {subtitleText}
                  </p>
                ) : null;
              })()}
            </div>

            {/* Moroccan Price Display */}
            <div className="p-4 rounded-2xl bg-[#fefaf0] border border-[#c5a869]/40 shadow-sm">
              <div className="flex items-center">
                <span className="text-3xl sm:text-4xl font-black text-gray-900 whitespace-nowrap" dir="ltr">
                  {formatPrice(product.price, lang)}
                </span>
              </div>

              {/* Fast Reassurance */}
              <div className="mt-3 pt-3 border-t border-[#c5a869]/20 flex flex-col items-start gap-2.5 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 text-emerald-800 border border-emerald-500/30 text-xs font-bold max-w-full shadow-2xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span>{isFr ? 'Vérifiez votre produit avant de payer' : 'افحص منتجك قبل أن تدفع'}</span>
                </span>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 text-emerald-800 border border-emerald-500/30 text-xs font-bold max-w-full shadow-2xs">
                  <Truck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span>{isFr ? 'Livraison gratuite 0 DH' : 'توصيل مجاني 0 درهم'}</span>
                </span>
              </div>
            </div>

            {/* Colors Selector - Only displayed when product has colors and 1 piece is selected */}
            {quantity === 1 && productColors.length > 0 && (
              <div className="space-y-2 animate-in fade-in duration-200">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-800 font-bold">
                    {isFr ? 'Couleur sélectionnée :' : 'اللون المختار:'}{' '}
                    <span className="text-[#996515] font-black">
                      {translateColorName(activeColor?.name || '', lang)}
                    </span>
                  </span>
                  <span className="text-gray-500 text-[11px]">
                    {isFr
                      ? `(${productColors.length} couleurs disponibles)`
                      : `(${productColors.length} ألوان متوفرة)`}
                  </span>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  {productColors.map((color, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleColorChange(idx)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        selectedColorIndex === idx
                          ? 'bg-[#fefaf0] border-[#c5a869] text-gray-900 shadow-sm ring-1 ring-[#c5a869] font-black scale-105'
                          : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-gray-300 flex-shrink-0"
                        style={{ backgroundColor: color.code }}
                      />
                      <span>{translateColorName(color.name, lang)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ================= TIERED BUNDLE PRICING (Buy 1, 2, 3) ================= */}
            {(() => {
              const tierOffers = calculateTierOffers(product, lang);
              const currentBundle = getBundlePriceForQuantity(product, quantity, lang);

              return (
                <div className="space-y-3 p-4 rounded-2xl bg-gradient-to-b from-[#fbf8ef] to-white border-2 border-[#c5a869]/40 shadow-xs">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-black text-gray-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#c5a869]" />
                      <span>
                        {isFr
                          ? 'Offres packs économies (Achetez plus, économisez plus) :'
                          : 'عروض باقات التوفير (اشتري أكثر ووفر أكثر):'}
                      </span>
                    </span>
                    {quantity > 1 && currentBundle.savingsMAD > 0 && (
                      <span className="text-[11px] font-black text-emerald-800 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                        <span>
                          {isFr ? 'Économisez' : 'وفرت'} {formatPrice(currentBundle.savingsMAD, lang)}
                        </span>
                        <span>🎉</span>
                      </span>
                    )}
                  </div>

                  {/* 2 Tier Offer Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {tierOffers.map((tier) => {
                      const isSelected = quantity === tier.quantity;
                      return (
                        <button
                          key={tier.quantity}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setQuantity(tier.quantity)}
                          style={
                            isSelected
                              ? {
                                  backgroundColor: '#ecfdf5',
                                  borderColor: '#059669',
                                  boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.22), 0 6px 14px -4px rgba(5, 150, 105, 0.25)',
                                }
                              : {
                                  backgroundColor: '#ffffff',
                                  borderColor: '#e5e7eb',
                                }
                          }
                          className={`relative p-3.5 rounded-xl border-2 appearance-none transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                            isFr ? 'text-left' : 'text-right'
                          } ${isSelected ? 'scale-[1.01]' : 'opacity-85 hover:opacity-100'}`}
                        >
                          {tier.badge && (
                            <div className={`absolute -top-2.5 ${isFr ? 'right-2.5' : 'left-2.5'}`}>
                              <span
                                className="px-2 py-0.5 rounded-full text-[9px] font-black shadow-xs"
                                style={{ backgroundColor: '#c5a869', color: '#000000' }}
                              >
                                {localizeTierBadge(tier.badge, lang)}
                              </span>
                            </div>
                          )}

                          <div className="w-full min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-sm font-black"
                                style={{ color: isSelected ? '#064e3b' : '#1f2937' }}
                              >
                                {tier.label}
                              </span>
                              <span
                                className="w-6 h-6 min-w-[24px] min-h-[24px] rounded-full border-2 flex items-center justify-center shrink-0 relative z-10 transition-all"
                                style={
                                  isSelected
                                    ? {
                                        backgroundColor: '#059669',
                                        borderColor: '#059669',
                                        color: '#ffffff',
                                      }
                                    : {
                                        backgroundColor: '#ffffff',
                                        borderColor: '#cbd5e1',
                                      }
                                }
                                aria-hidden="true"
                              >
                                {isSelected && (
                                  <Check
                                    size={14}
                                    strokeWidth={3.2}
                                    color="#ffffff"
                                    className="w-3.5 h-3.5 block shrink-0"
                                  />
                                )}
                              </span>
                            </div>
                            <p
                              className={`text-[11px] line-clamp-1 mt-0.5 ${
                                isSelected ? 'font-semibold' : ''
                              }`}
                              style={{ color: isSelected ? '#065f46' : '#6b7280' }}
                            >
                              {tier.subLabel}
                            </p>
                          </div>

                          <div
                            className="mt-2.5 pt-2 border-t w-full min-w-0"
                            style={{ borderColor: isSelected ? '#a7f3d0' : '#f3f4f6' }}
                          >
                            <div className="flex items-baseline justify-between gap-1.5">
                              <span
                                className="text-base font-black"
                                style={{ color: isSelected ? '#064e3b' : '#111827' }}
                              >
                                {formatPrice(tier.totalPrice, lang)}
                              </span>
                              {tier.quantity > 1 && (
                                <span
                                  className="text-[11px] line-through"
                                  style={{ color: '#9ca3af' }}
                                >
                                  {formatPrice(tierOffers[0].totalPrice * tier.quantity, lang)}
                                </span>
                              )}
                            </div>
                            {tier.quantity > 1 && (
                              <span
                                className="block text-[10px] font-bold mt-0.5"
                                style={{ color: '#065f46' }}
                              >
                                {isFr
                                  ? `(${formatPrice(tier.unitPrice, lang)} / pièce)`
                                  : `(${formatPrice(tier.unitPrice, lang)} للقطعة)`}
                              </span>
                            )}

                            <div className="mt-2 flex items-center justify-between">
                              {isSelected ? (
                                <span
                                  className="relative z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black shadow-xs"
                                  style={{ backgroundColor: '#059669', color: '#ffffff' }}
                                >
                                  <Check
                                    size={12}
                                    strokeWidth={3.2}
                                    color="#ffffff"
                                    className="w-3 h-3 block shrink-0"
                                  />
                                  <span style={{ color: '#ffffff' }}>
                                    {isFr ? 'Pack sélectionné' : 'تم اختيار هذه الباقة'}
                                  </span>
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold"
                                  style={{ backgroundColor: '#f3f4f6', color: '#6b7280' }}
                                >
                                  {isFr ? 'Choisir ce pack' : 'اضغط للاختيار'}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Selected Bundle Confirmation Bar */}
                  {(() => {
                    const activeTier =
                      tierOffers.find((t) => t.quantity === quantity) || tierOffers[0];
                    if (!activeTier) return null;
                    return (
                      <div
                        className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs w-full min-w-0"
                        style={{
                          backgroundColor: '#ecfdf5',
                          borderColor: '#34d399',
                          color: '#064e3b',
                        }}
                      >
                        <span
                          className="flex items-center gap-2 font-black min-w-0"
                          style={{ color: '#064e3b' }}
                        >
                          <span
                            className="w-5 h-5 min-w-[20px] min-h-[20px] rounded-full flex items-center justify-center shrink-0"
                            style={{ backgroundColor: '#059669', color: '#ffffff' }}
                            aria-hidden="true"
                          >
                            <Check
                              size={12}
                              strokeWidth={3.2}
                              color="#ffffff"
                              className="w-3 h-3 block shrink-0"
                            />
                          </span>
                          <span className="truncate" style={{ color: '#064e3b' }}>
                            {isFr
                              ? `Pack choisi : ${activeTier.label}`
                              : `الباقة المختارة حالياً: ${activeTier.label}`}
                          </span>
                        </span>
                        <span
                          className="font-black whitespace-nowrap shrink-0"
                          style={{ color: '#064e3b' }}
                        >
                          {formatPrice(activeTier.totalPrice, lang)}
                        </span>
                      </div>
                    );
                  })()}

                  {/* When quantity > 1 and product has colors, show dedicated color selector */}
                  {quantity > 1 && productColors.length > 0 && (
                    <div className="pt-3 border-t border-[#c5a869]/20 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-1.5">
                        <span className="text-xs font-black text-gray-900 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#c5a869]" />
                          <span>
                            {isFr
                              ? `Couleurs du pack (${quantity} pièces) :`
                              : `تحديد ألوان القطع في باقتك (${quantity} قطع):`}
                          </span>
                        </span>
                        <span className="text-[11px] text-gray-500 font-semibold">
                          {isFr ? 'Choisissez la couleur de chaque pièce' : 'اختر لون كل قطعة على حدة'}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {Array.from({ length: quantity }).map((_, itemIdx) => {
                          const currentPieceColor =
                            multiColors[itemIdx] ||
                            productColors[itemIdx % productColors.length]?.name ||
                            productColors[0]?.name;
                          return (
                            <div
                              key={itemIdx}
                              className="p-3 rounded-xl bg-white border border-gray-200/90 shadow-2xs space-y-2"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-gray-800 flex items-center gap-1.5">
                                  <span className="w-4 h-4 rounded-full gold-gradient-bg text-black font-black text-[10px] flex items-center justify-center">
                                    {itemIdx + 1}
                                  </span>
                                  <span>
                                    {isFr ? `Pièce N° ${itemIdx + 1} :` : `لون القطعة رقم (${itemIdx + 1}):`}
                                  </span>
                                </span>
                                <span className="text-[11px] font-black text-[#996515] bg-[#c5a869]/15 border border-[#c5a869]/30 px-2.5 py-0.5 rounded-full">
                                  {translateColorName(currentPieceColor || '', lang)}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 flex-wrap">
                                {productColors.map((color, cIdx) => {
                                  const isChosen = currentPieceColor === color.name;
                                  return (
                                    <button
                                      key={cIdx}
                                      type="button"
                                      onClick={() => {
                                        const next = [...multiColors];
                                        next[itemIdx] = color.name;
                                        setMultiColors(next);
                                      }}
                                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs transition cursor-pointer select-none ${
                                        isChosen
                                          ? 'bg-[#fefaf0] border-[#c5a869] text-gray-900 font-black shadow-xs ring-1 ring-[#c5a869]'
                                          : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                                      }`}
                                    >
                                      <span
                                        className="w-3.5 h-3.5 rounded-full border border-gray-300 flex-shrink-0"
                                        style={{ backgroundColor: color.code }}
                                      />
                                      <span>{translateColorName(color.name, lang)}</span>
                                      {isChosen && <Check className="w-3 h-3 text-[#c5a869] stroke-[3]" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-[11px] font-bold text-gray-700 flex items-center justify-between flex-wrap gap-2">
                        <span>{isFr ? 'Votre sélection :' : 'تشكيلة باقتك:'}</span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {multiColors.slice(0, quantity).map((cName, idx) => (
                            <span key={idx} className="bg-white px-2 py-0.5 rounded border border-gray-200 text-[#996515]">
                              {isFr ? `Pièce ${idx + 1}:` : `قطعة ${idx + 1}:`}{' '}
                              <strong className="text-gray-900">{translateColorName(cName, lang)}</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Stock Urgency */}
            {product.stock <= 8 && product.stock > 0 && (
              <div className="text-xs text-amber-700 font-bold animate-pulse flex items-center gap-1.5 pt-1">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                <span>
                  {isFr
                    ? `Dépêchez-vous ! Plus que ${product.stock} pièces en stock`
                    : `سارع بالطلب! باقي ${product.stock} قطع فقط متوفرة في المخزن`}
                </span>
              </div>
            )}

            {/* Action Buttons: COD primary + Add to Cart */}
            <div className="space-y-3 pt-2">
              <button
                onClick={handleInstantBuy}
                className="w-full flex flex-col items-center justify-center gap-0.5 px-5 py-3.5 rounded-2xl gold-gradient-bg text-black shadow-lg shadow-[#c5a869]/30 ring-1 ring-inset ring-white/40 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
              >
                <span className="flex items-center justify-center gap-2 text-base sm:text-lg font-black leading-snug">
                  <Zap className="w-5 h-5 fill-black flex-shrink-0" />
                  <span>{isFr ? 'Commander maintenant' : 'اطلب الآن'}</span>
                </span>
                <span className="text-[11px] sm:text-xs font-extrabold text-black/80 tracking-tight">
                  {isFr
                    ? 'Paiement à la livraison après vérification'
                    : 'الدفع عند الاستلام • خلص ملي توصلك'}
                </span>
              </button>

            </div>

            {/* 3 Pillars Summary Box */}
            <div className="p-4 rounded-xl bg-white border border-gray-200 shadow-sm space-y-2 text-xs text-gray-700">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#b8860b] flex-shrink-0" />
                <span>
                  {isFr ? (
                    <>
                      <strong className="text-gray-900">Livraison gratuite & rapide :</strong> réception sous
                      24 à 48h partout au Maroc.
                    </>
                  ) : (
                    <>
                      <strong className="text-gray-900">توصيل مجاني وسريع:</strong> يصلك خلال 24 إلى 48 ساعة
                      لجميع مدن المغرب.
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>
                  {isFr ? (
                    <>
                      <strong className="text-gray-900">Vérification avant paiement :</strong> ouvrez le colis
                      et inspectez le produit devant le livreur.
                    </>
                  ) : (
                    <>
                      <strong className="text-gray-900">معاينة قبل الدفع:</strong> تفتح الطرد وتفحص المنتج
                      قبل تسليم المبلغ للموزع.
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <span>
                  {isFr ? (
                    <>
                      <strong className="text-gray-900">Échange & Certificat de garantie :</strong> échange sous 7 jours et
                      certificat de garantie officiel d’un an remis à l’achat.
                    </>
                  ) : (
                    <>
                      <strong className="text-gray-900">استبدال وشهادة ضمان لمدة سنة:</strong> إمكانية الاستبدال خلال 7
                      أيام، وعند شراء أي منتج تحصلون على شهادة ضمان رسمية لمدة سنة كاملة.
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* Dedicated 1-Year Warranty Certificate & Free Gift Cards */}
            <div className="space-y-3 w-full min-w-0">
              <div className="w-full min-w-0 p-3.5 rounded-xl bg-gradient-to-r from-[#fefaf0] to-amber-50/70 border border-[#c5a869]/60 flex items-start sm:items-center gap-3 shadow-xs">
                <div
                  className="relative z-10 w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center shrink-0 shadow-sm"
                  style={{ backgroundColor: '#11131a', color: '#f3d999' }}
                  aria-hidden="true"
                >
                  <ShieldCheck
                    size={22}
                    strokeWidth={2.2}
                    color="#f3d999"
                    className="w-[22px] h-[22px] block shrink-0"
                  />
                </div>
                <div className="flex-1 min-w-0 text-xs leading-relaxed text-slate-800 break-words">
                  <div className="font-black text-[#8a5a00]">
                    {isFr
                      ? 'Certificat de garantie officiel d’un an inclus'
                      : 'شهادة ضمان رسمية لمدة سنة كاملة عند الشراء'}
                  </div>
                  <p className="text-[11px] text-slate-700 mt-0.5">
                    {isFr
                      ? 'À l’achat de ce produit, vous obtenez un certificat de garantie officiel d’un an contre tout défaut de fabrication.'
                      : 'عند شراء هذا المنتج أو أي منتج آخر من المتجر، يحصل الزبون على شهادة ضمان رسمية لمدة سنة ضد أي عطب مصنعي مع رمز تحقق QR.'}
                  </p>
                </div>
              </div>

              <div className="w-full min-w-0 p-3.5 rounded-xl bg-gradient-to-r from-emerald-50 to-[#fefaf0] border border-emerald-300/80 flex items-start sm:items-center gap-3 shadow-xs">
                <div
                  className="relative z-10 w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center shrink-0 shadow-sm"
                  style={{ backgroundColor: '#059669', color: '#ffffff' }}
                  aria-hidden="true"
                >
                  <Gift
                    size={22}
                    strokeWidth={2.2}
                    color="#ffffff"
                    className="w-[22px] h-[22px] block shrink-0"
                  />
                </div>
                <div className="flex-1 min-w-0 text-xs leading-relaxed text-slate-800 break-words">
                  <div className="font-black text-emerald-900">
                    {isFr
                      ? 'Cadeau gratuit offert avec votre achat'
                      : 'هدية مجانية عند شراء أي منتج'}
                  </div>
                  <p className="text-[11px] text-slate-700 mt-0.5">
                    {isFr
                      ? 'Pour l’achat de ce produit ou de tout autre article du site, vous recevez un cadeau gratuit avec votre commande.'
                      : 'عند شراء هذا المنتج أو أي منتج آخر من الموقع، سوف يحصل الزبون على هدية مجانية مميزة مرفقة مع طلبيته.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================= SECTION 3: VIDEO SHOWCASE ================= */}
        {((product.videos && product.videos.length > 0) || isAdmin) && (
          <div
            id="video-section"
            className={`rounded-3xl bg-white border border-gray-200 p-5 sm:p-10 space-y-6 shadow-sm ${
              isFr ? 'text-left' : 'text-right'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#fefaf0] text-xs font-bold text-[#996515] border border-[#c5a869]/30 mb-2">
                  <Play className="w-3.5 h-3.5 fill-[#b8860b] text-[#b8860b]" />
                  <span>{isFr ? 'Aperçu vidéo en direct' : 'معاينة حية ومباشرة'}</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-gray-900">
                  {isFr ? 'Découvrez le produit de près' : 'اكتشف المنتج عن قرب'}
                </h2>
                <p className="text-xs sm:text-sm text-gray-600 mt-1">
                  {isFr
                    ? 'Découvrez la qualité des matériaux, les finitions et chaque détail pratique avant d’acheter'
                    : 'شاهد جودة التصنيع، التصميم العصري، وأدق التفاصيل العملية قبل الشراء'}
                </p>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    if (isManagingVideos) {
                      setIsManagingVideos(false);
                    } else {
                      handleOpenVideoManager();
                    }
                  }}
                  disabled={isUploadingVideo || isSavingVideos}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#fefaf0] hover:bg-[#c5a869]/20 text-[#996515] border border-[#c5a869]/50 text-xs sm:text-sm font-bold transition cursor-pointer self-start sm:self-auto disabled:opacity-50"
                >
                  {isManagingVideos ? (
                    <>
                      <X className="w-4 h-4" />
                      <span>{isFr ? 'Fermer l’éditeur' : 'إغلاق إدارة الفيديوهات'}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>
                        {isFr ? 'Ajouter / gérer les vidéos' : 'إضافة / إدارة الفيديوهات'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>

            {isAdmin && isManagingVideos && (
              <div className="rounded-2xl bg-[#11131a] border border-[#c5a869]/40 p-4 sm:p-6 space-y-5 shadow-lg text-right" dir="rtl">
                <VideoUploader
                  videos={draftVideos}
                  onChange={setDraftVideos}
                  productImages={product.images || []}
                  maxVideos={8}
                  onUploadingChange={setIsUploadingVideo}
                />

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsManagingVideos(false)}
                    disabled={isSavingVideos || isUploadingVideo}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-gray-200 transition cursor-pointer disabled:opacity-50"
                  >
                    {isFr ? 'Annuler' : 'إلغاء'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveVideos}
                    disabled={isSavingVideos || isUploadingVideo}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl gold-gradient-bg text-black font-black text-xs sm:text-sm shadow hover:brightness-110 transition cursor-pointer disabled:opacity-50"
                  >
                    {isSavingVideos ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{isFr ? 'Enregistrement...' : 'جاري الحفظ...'}</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>
                          {isUploadingVideo
                            ? isFr
                              ? 'Upload en cours...'
                              : 'انتظر اكتمال الرفع...'
                            : isFr
                              ? 'Enregistrer les vidéos'
                              : 'حفظ الفيديوهات'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {product.videos && product.videos.length > 0 ? (
              <div
                className={`grid grid-cols-1 gap-6 ${
                  product.videos.length > 1 ? 'md:grid-cols-2' : 'max-w-3xl mx-auto'
                }`}
              >
                {product.videos.map((vid, idx) => (
                  <div
                    key={`${vid.url}-${idx}`}
                    className="relative rounded-2xl bg-white border border-gray-200 overflow-hidden shadow-md flex flex-col justify-between"
                  >
                    <ProductVideoPlayer vid={vid} fallbackTitle={product.name} isFr={isFr} />

                    <div className="p-4 bg-gray-50 flex items-center justify-between gap-3 border-t border-gray-200">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-gray-900 truncate">
                          {vid.title || product.name}
                        </h4>
                        <span className="text-[11px] text-gray-500">
                          {isFr ? 'Vidéo démonstrative HD' : 'فيديو توضيحي بدقة عالية'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {vid.duration && (
                          <span className="text-xs font-mono font-bold text-[#996515] bg-[#fefaf0] px-2.5 py-1 rounded-full border border-[#c5a869]/30">
                            {vid.duration}
                          </span>
                        )}

                        {isAdmin && !isManagingVideos && (
                          <button
                            type="button"
                            onClick={() => handleQuickDeleteVideo(idx)}
                            disabled={deletingVideoIdx !== null}
                            className="p-1.5 rounded-lg text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 transition cursor-pointer disabled:opacity-50"
                            title={isFr ? 'Supprimer cette vidéo' : 'حذف هذا الفيديو'}
                          >
                            {deletingVideoIdx === idx ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              isAdmin &&
              !isManagingVideos && (
                <div className="rounded-2xl border-2 border-dashed border-[#c5a869]/40 bg-[#fefaf0]/60 p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#fefaf0] border border-[#c5a869]/40 flex items-center justify-center text-[#996515] mx-auto">
                    <Film className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-gray-900">
                      {isFr
                        ? 'Aucune vidéo ajoutée à ce produit'
                        : 'لا توجد فيديوهات لهذا المنتج بعد'}
                    </p>
                    <p className="text-xs text-gray-600">
                      {isFr
                        ? 'Ajoutez des vidéos depuis votre appareil ou des liens YouTube pour augmenter la confiance des clients.'
                        : 'ارفع فيديو من هاتفك أو حاسوبك أو أضف رابط يوتيوب لعرضه للزبناء داخل صفحة المنتج.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenVideoManager}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl gold-gradient-bg text-black font-black text-xs sm:text-sm shadow hover:brightness-110 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isFr ? 'Ajouter une vidéo' : 'إضافة فيديو للمنتج'}</span>
                  </button>
                </div>
              )
            )}
          </div>
        )}

        {/* ================= SECTION 3.5: PRODUCT IMAGES STRIP ================= */}
        {productImages.length > 0 && (
          <div
            id="images-strip-section"
            className={`rounded-3xl bg-white border border-gray-200 p-5 sm:p-8 space-y-5 shadow-sm overflow-x-clip ${
              isFr ? 'text-left' : 'text-right'
            }`}
          >
            <div className="flex items-end justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fefaf0] text-xs font-bold text-[#996515] border border-[#c5a869]/30 mb-2">
                  <Images className="w-3.5 h-3.5 text-[#b8860b] shrink-0" />
                  <span>{isFr ? 'Photos réelles du produit' : 'صور المنتج'}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-gray-900">
                  {isFr ? 'Galerie en défilement' : 'شريط صور المنتج'}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-full bg-gray-100 border border-gray-200 text-xs font-bold text-gray-700 font-mono">
                  {productImages.length} {isFr ? 'photos' : 'صور'}
                </span>

                {productImages.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollImageStrip('prev')}
                      aria-label={isFr ? 'Image précédente' : 'الصورة السابقة'}
                      className="w-9 h-9 rounded-full bg-white hover:bg-[#fefaf0] border border-gray-200 hover:border-[#c5a869] text-gray-700 hover:text-[#996515] flex items-center justify-center shadow-2xs transition cursor-pointer"
                    >
                      {isFr ? (
                        <ChevronLeft className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollImageStrip('next')}
                      aria-label={isFr ? 'Image suivante' : 'الصورة التالية'}
                      className="w-9 h-9 rounded-full bg-white hover:bg-[#fefaf0] border border-gray-200 hover:border-[#c5a869] text-gray-700 hover:text-[#996515] flex items-center justify-center shadow-2xs transition cursor-pointer"
                    >
                      {isFr ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronLeft className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div
              ref={imageStripRef}
              className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2 -mx-1 px-1"
            >
              {productImages.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setStripLightboxIndex(idx)}
                  className="group relative flex-shrink-0 snap-center w-[76%] sm:w-[45%] md:w-[32%] lg:w-[28%] aspect-square rounded-2xl bg-[#f8f9fb] border-2 border-gray-200 hover:border-[#c5a869] overflow-hidden shadow-xs hover:shadow-md transition-all cursor-zoom-in p-2"
                  aria-label={
                    isFr ? `Agrandir la photo ${idx + 1}` : `تكبير صورة المنتج ${idx + 1}`
                  }
                >
                  <img
                    src={img}
                    alt={`${product.name} - ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/assets/qevorin_hero.jpg';
                    }}
                    className="w-full h-full object-contain rounded-xl bg-white transition-transform duration-300 group-hover:scale-105"
                  />

                  <span
                    className={`absolute top-3 ${
                      isFr ? 'left-3' : 'right-3'
                    } px-2 py-0.5 rounded-full bg-white/90 backdrop-blur-sm border border-gray-200 text-[10px] font-black text-gray-700 font-mono shadow-2xs`}
                  >
                    {idx + 1}/{productImages.length}
                  </span>

                  <span
                    className={`absolute bottom-3 ${
                      isFr ? 'right-3' : 'left-3'
                    } w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm border border-gray-200 text-[#996515] flex items-center justify-center shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity`}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Fullscreen Image Strip Lightbox */}
        {stripLightboxIndex !== null && productImages[stripLightboxIndex] && (
          <div
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setStripLightboxIndex(null)}
            role="dialog"
            aria-modal="true"
            aria-label={product.name}
          >
            <button
              type="button"
              onClick={() => setStripLightboxIndex(null)}
              aria-label={isFr ? 'Fermer' : 'إغلاق'}
              className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="absolute top-5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-mono font-bold border border-white/20">
              {stripLightboxIndex + 1} / {productImages.length}
            </span>

            {productImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setStripLightboxIndex((prev) =>
                      prev === null
                        ? null
                        : (prev - 1 + productImages.length) % productImages.length
                    );
                  }}
                  aria-label={isFr ? 'Photo précédente' : 'الصورة السابقة'}
                  className={`absolute ${
                    isFr ? 'left-3 sm:left-6' : 'right-3 sm:right-6'
                  } top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center transition cursor-pointer`}
                >
                  {isFr ? (
                    <ChevronLeft className="w-6 h-6" />
                  ) : (
                    <ChevronRight className="w-6 h-6" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setStripLightboxIndex((prev) =>
                      prev === null ? null : (prev + 1) % productImages.length
                    );
                  }}
                  aria-label={isFr ? 'Photo suivante' : 'الصورة التالية'}
                  className={`absolute ${
                    isFr ? 'right-3 sm:right-6' : 'left-3 sm:left-6'
                  } top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center transition cursor-pointer`}
                >
                  {isFr ? (
                    <ChevronRight className="w-6 h-6" />
                  ) : (
                    <ChevronLeft className="w-6 h-6" />
                  )}
                </button>
              </>
            )}

            <img
              src={productImages[stripLightboxIndex]}
              alt={`${product.name} - ${stripLightboxIndex + 1}`}
              onClick={(e) => e.stopPropagation()}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/assets/qevorin_hero.jpg';
              }}
              className="max-w-full max-h-[85vh] object-contain rounded-2xl bg-white p-2 shadow-2xl"
            />
          </div>
        )}

        {/* ================= SECTION 4: DESCRIPTION & FEATURES ================= */}
        <div className="rounded-3xl bg-white border border-gray-200 overflow-hidden shadow-sm">
          {/* Section Header */}
          <div className={`px-6 py-4 border-b border-gray-200 bg-gray-50/90 flex items-center gap-2 ${isFr ? 'text-left' : 'text-right'}`}>
            <Sparkles className="w-4 h-4 flex-shrink-0 text-[#b8860b]" />
            <h2 className="text-sm sm:text-base font-bold text-[#8a5a00]">
              {isFr ? 'Description & Détails' : 'وصف المنتج ومميزاته'}
            </h2>
          </div>

          {/* Section Content */}
          <div className={`p-6 sm:p-10 ${isFr ? 'text-left' : 'text-right'}`}>
            {/* Description & Features */}
            <div className="space-y-6 max-w-4xl">
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-3">
                    {isFr ? 'À propos de ce modèle' : 'عن هذا الموديل'}
                  </h3>
                  <p className="text-sm sm:text-base text-gray-700 leading-relaxed whitespace-pre-line">
                    {translateProductDescription(product.description, lang)}
                  </p>
                </div>

                {(() => {
                  const allFeatures = Array.isArray(product.features) ? product.features : [];
                  if (allFeatures.length === 0 && !isAdmin) {
                    return null;
                  }

                  const handleSaveEditedFeature = async (idx: number) => {
                    const trimmed = editingFeatureValue.trim();
                    if (!trimmed || isSavingFeature) return;
                    setIsSavingFeature(true);
                    try {
                      const nextFeatures = [...allFeatures];
                      nextFeatures[idx] = trimmed;
                      const res = await updateProduct(product.id, { features: nextFeatures });
                      if (res.ok) {
                        setEditingFeatureIdx(null);
                        setEditingFeatureValue('');
                      }
                    } finally {
                      setIsSavingFeature(false);
                    }
                  };

                  const handleDeleteFeature = async (idx: number) => {
                    if (isSavingFeature || deletingFeatureIdx !== null) return;
                    setDeletingFeatureIdx(idx);
                    try {
                      const nextFeatures = allFeatures.filter((_, i) => i !== idx);
                      await updateProduct(product.id, { features: nextFeatures });
                      if (editingFeatureIdx === idx) {
                        setEditingFeatureIdx(null);
                        setEditingFeatureValue('');
                      }
                    } finally {
                      setDeletingFeatureIdx(null);
                    }
                  };

                  const handleAddNewFeature = async () => {
                    const trimmed = newFeatureValue.trim();
                    if (!trimmed || isSavingFeature) return;
                    setIsSavingFeature(true);
                    try {
                      const nextFeatures = [...allFeatures, trimmed];
                      const res = await updateProduct(product.id, { features: nextFeatures });
                      if (res.ok) {
                        setNewFeatureValue('');
                        setIsAddingFeature(false);
                      }
                    } finally {
                      setIsSavingFeature(false);
                    }
                  };

                  return (
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                          <Sparkles className="w-5 h-5 text-[#b8860b]" />
                          <span>{isFr ? 'Points forts exclusifs :' : 'أهم المميزات الحصرية:'}</span>
                        </h3>

                        {isAdmin && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddingFeature((prev) => !prev);
                                setEditingFeatureIdx(null);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fefaf0] hover:bg-[#c5a869]/20 text-[#996515] border border-[#c5a869]/50 text-xs font-bold transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{isFr ? 'Ajouter un point fort' : 'إضافة ميزة جديدة'}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {isAdmin && isAddingFeature && (
                        <div className="mb-4 p-3 rounded-xl bg-[#fefaf0] border border-[#c5a869]/50 flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={newFeatureValue}
                            onChange={(e) => setNewFeatureValue(e.target.value)}
                            placeholder={
                              isFr
                                ? 'Saisir un nouveau point fort...'
                                : 'اكتب الميزة الحصرية الجديدة هنا...'
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddNewFeature();
                              } else if (e.key === 'Escape') {
                                setIsAddingFeature(false);
                                setNewFeatureValue('');
                              }
                            }}
                            className="flex-1 bg-white border border-[#c5a869]/50 rounded-lg px-3 py-2 text-xs sm:text-sm text-gray-900 focus:outline-none focus:border-[#996515]"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isSavingFeature || !newFeatureValue.trim()}
                              onClick={handleAddNewFeature}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg gold-gradient-bg text-black font-bold text-xs disabled:opacity-50 cursor-pointer"
                            >
                              {isSavingFeature ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{isFr ? 'Enregistrer' : 'حفظ'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isSavingFeature}
                              onClick={() => {
                                setIsAddingFeature(false);
                                setNewFeatureValue('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{isFr ? 'Annuler' : 'إلغاء'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {allFeatures.length === 0 ? (
                        <div className="p-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 text-xs text-gray-500 text-center">
                          {isFr
                            ? 'Aucun point fort ajouté pour le moment.'
                            : 'لا توجد مميزات حصرية مضافة حالياً لهذا المنتج.'}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {allFeatures.map((feat, idx) => {
                            const isWarranty =
                              feat.includes('ضمان') || feat.toLowerCase().includes('garantie');
                            const isEditingThis = isAdmin && editingFeatureIdx === idx;
                            const isDeletingThis = deletingFeatureIdx === idx;

                            return (
                              <div
                                key={idx}
                                className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border text-xs sm:text-sm transition ${
                                  isWarranty
                                    ? 'bg-[#fefaf0] border-[#c5a869]/50 text-gray-900 ring-1 ring-[#c5a869]/25 shadow-xs'
                                    : 'bg-gray-50 border-gray-200 text-gray-800'
                                }`}
                              >
                                {isEditingThis ? (
                                  <div className="flex-1 flex flex-col gap-2">
                                    <input
                                      type="text"
                                      value={editingFeatureValue}
                                      onChange={(e) => setEditingFeatureValue(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleSaveEditedFeature(idx);
                                        } else if (e.key === 'Escape') {
                                          setEditingFeatureIdx(null);
                                          setEditingFeatureValue('');
                                        }
                                      }}
                                      autoFocus
                                      className="w-full bg-white border border-[#c5a869] rounded-lg px-2.5 py-1.5 text-xs sm:text-sm text-gray-900 focus:outline-none"
                                    />
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={isSavingFeature || !editingFeatureValue.trim()}
                                        onClick={() => handleSaveEditedFeature(idx)}
                                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg gold-gradient-bg text-black font-bold text-xs disabled:opacity-50 cursor-pointer"
                                      >
                                        {isSavingFeature ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Check className="w-3 h-3" />
                                        )}
                                        <span>{isFr ? 'Enregistrer' : 'حفظ'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isSavingFeature}
                                        onClick={() => {
                                          setEditingFeatureIdx(null);
                                          setEditingFeatureValue('');
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold text-xs cursor-pointer"
                                      >
                                        <X className="w-3 h-3" />
                                        <span>{isFr ? 'Annuler' : 'إلغاء'}</span>
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-start gap-3 flex-1">
                                      {isWarranty ? (
                                        <ShieldCheck className="w-5 h-5 text-[#996515] flex-shrink-0 mt-0.5" />
                                      ) : (
                                        <CheckCircle2 className="w-5 h-5 text-[#b8860b] flex-shrink-0 mt-0.5" />
                                      )}
                                      <span className={isWarranty ? 'font-bold text-[#996515]' : 'font-medium'}>
                                        {localizeProductFeature(feat, lang)}
                                      </span>
                                    </div>

                                    {isAdmin && (
                                      <div className="flex items-center gap-1 flex-shrink-0">
                                        <button
                                          type="button"
                                          disabled={isSavingFeature || deletingFeatureIdx !== null}
                                          onClick={() => {
                                            setEditingFeatureIdx(idx);
                                            setEditingFeatureValue(feat);
                                            setIsAddingFeature(false);
                                          }}
                                          className="p-1.5 rounded-lg bg-white hover:bg-amber-50 text-[#996515] border border-gray-200 hover:border-[#c5a869] transition cursor-pointer"
                                          title={isFr ? 'Modifier' : 'تعديل الميزة'}
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isSavingFeature || deletingFeatureIdx !== null}
                                          onClick={() => handleDeleteFeature(idx)}
                                          className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-gray-200 hover:border-rose-300 transition cursor-pointer"
                                          title={isFr ? 'Supprimer' : 'حذف الميزة'}
                                        >
                                          {isDeletingThis ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          ) : (
                                            <Trash2 className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
          </div>
        </div>

        {/* ================= SECTION 7: HOW TO ORDER IN MOROCCO ================= */}
        <div className="rounded-3xl bg-white border border-gray-200 p-6 sm:p-10 text-center space-y-8 shadow-sm">
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900">
              {isFr ? 'Comment commander facilement ?' : 'كيفاش تطلب المنتوج ديالك؟'}
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 mt-1">
              {isFr
                ? '3 étapes simples et rapides sans aucune carte bancaire'
                : '3 خطوات بسيطة ومباشرة بدون الحاجة لأي بطاقة بنكية'}
            </p>
          </div>

          <div className={`grid grid-cols-1 md:grid-cols-3 gap-6 ${isFr ? 'text-left' : 'text-right'}`}>
            {/* Step 1 */}
            <div className="p-6 rounded-2xl bg-[#fafafa] border border-gray-200 relative shadow-sm">
              <span
                className={`absolute top-4 w-8 h-8 rounded-full gold-gradient-bg text-black font-black flex items-center justify-center text-sm shadow ${
                  isFr ? 'right-4' : 'left-4'
                }`}
              >
                1
              </span>
              <h3 className="text-base font-bold text-gray-900 mb-2">
                {isFr ? 'Choisissez votre modèle' : 'اختر المنتج واللون'}
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                {isFr
                  ? 'Sélectionnez la couleur et le pack souhaité puis cliquez sur « Commander maintenant ».'
                  : 'حدد اللون المفضل لديك والكمية، ثم اضغط على زر "اطلب الآن".'}
              </p>
            </div>

            {/* Step 2 */}
            <div className="p-6 rounded-2xl bg-[#fafafa] border border-gray-200 relative shadow-sm">
              <span
                className={`absolute top-4 w-8 h-8 rounded-full gold-gradient-bg text-black font-black flex items-center justify-center text-sm shadow ${
                  isFr ? 'right-4' : 'left-4'
                }`}
              >
                2
              </span>
              <h3 className="text-base font-bold text-gray-900 mb-2">
                {isFr ? 'Confirmez la livraison' : 'أكد معلومات التوصيل'}
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                {isFr
                  ? 'Saisissez votre nom, téléphone, ville et adresse. Notre équipe confirme rapidement par appel ou WhatsApp.'
                  : 'املأ اسمك ورقم هاتفك ومدينتك. سيتصل بك فريقنا هاتفياً أو عبر الواتساب لتأكيد الإرسال.'}
              </p>
            </div>

            {/* Step 3 */}
            <div className="p-6 rounded-2xl bg-[#fafafa] border border-gray-200 relative shadow-sm">
              <span
                className={`absolute top-4 w-8 h-8 rounded-full gold-gradient-bg text-black font-black flex items-center justify-center text-sm shadow ${
                  isFr ? 'right-4' : 'left-4'
                }`}
              >
                3
              </span>
              <h3 className="text-base font-bold text-gray-900 mb-2">
                {isFr ? 'Payez à la réception' : 'توصل بالطلب حتى لباب دارك'}
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                {isFr
                  ? 'Ouvrez le colis devant le livreur, vérifiez votre produit puis réglez en espèces.'
                  : 'يسلمك الموزع الطلب، تفتحه وتتأكد من جودته ثم تدفع المبلغ المتفق عليه نقداً.'}
              </p>
            </div>
          </div>

          <div className="pt-4">
            <button
              onClick={handleInstantBuy}
              className="inline-flex items-center gap-2 px-10 py-4 rounded-xl gold-gradient-bg text-black font-black text-base shadow-xl hover:brightness-105 active:scale-95 transition cursor-pointer"
            >
              <Zap className="w-5 h-5 fill-black" />
              <span>
                {isFr
                  ? 'Confirmer ma commande - Paiement à la livraison'
                  : 'أكد طلبك الآن - الدفع عند الاستلام'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= STICKY MOBILE ACTION BAR ================= */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-gray-200/90 px-3 py-2.5 z-40 shadow-2xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={product.images[activeImageIndex] || product.images[0] || '/assets/qevorin_hero.jpg'}
            alt={product.name}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = '/assets/qevorin_hero.jpg';
            }}
            className="w-10 h-10 rounded-lg object-cover border border-gray-200 flex-shrink-0 shadow-xs"
          />
          <div className={`min-w-0 ${isFr ? 'text-left' : 'text-right'}`}>
            <span className="text-[10px] text-gray-500 block truncate leading-none mb-1">
              {product.name}
            </span>
            <div className="flex items-center flex-wrap gap-1.5">
              <span className="text-sm font-black text-gray-900 leading-none whitespace-nowrap" dir="ltr">
                {formatPrice(getBundlePriceForQuantity(product, quantity, lang).totalPrice, lang)}
              </span>
              <span className="text-[9px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded whitespace-nowrap">
                {isFr ? 'Livraison 0 DH' : 'توصيل مجاني'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <a
            href={buildWhatsAppUrl(
              settings?.whatsappNumber,
              isFr
                ? `Bonjour, je souhaite commander ${product.name} (Réf : ${product.sku})`
                : `السلام عليكم، بغيت نطلب المنتج ${product.name} (رمز: ${product.sku})`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 active:scale-95 transition"
            title={isFr ? 'Commander via WhatsApp' : 'طلب عبر الواتساب'}
          >
            <MessageCircle className="w-5 h-5 text-emerald-600" />
          </a>

          <button
            onClick={handleInstantBuy}
            className="px-4 py-2.5 rounded-xl gold-gradient-bg text-black font-extrabold text-xs shadow-md active:scale-95 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Zap className="w-4 h-4 fill-black" />
            <span>{isFr ? 'Commander' : 'اطلب الآن'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
