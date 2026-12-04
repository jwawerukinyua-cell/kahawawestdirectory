import React, { useState, useEffect } from 'react';
import { MapPin, Star, Phone, MessageSquare, ShieldCheck, ChevronRight, CreditCard, Tag, Lock, Building2, Eye } from 'lucide-react';
import { Business } from '../../types';
import { VerifiedBadge } from '../ui/VerifiedBadge';
import { ListingImage } from '../ui/ListingImage';
import { trackBusinessInteraction } from '../../lib/tracking';
import { formatKenyanPhoneForTel, getWhatsAppChatUrl } from '../../lib/phoneUtils';
import { isBusinessContactGated, HOUSING_CONTACT_UNLOCK_FEE, maskPhoneNumber } from '../../lib/contactGating';

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
  </svg>
);

interface BusinessCardProps {
  business: Business;
  onViewDetails: (business: Business) => void;
  onClaim: (business: Business) => void;
  onUnlockContact?: (business: Business) => void;
  isCompact?: boolean;
}

const BusinessCardComponent: React.FC<BusinessCardProps> = ({
  business,
  onViewDetails,
  onClaim,
  onUnlockContact,
  isCompact = false,
}) => {
  const [isGated, setIsGated] = useState(() => isBusinessContactGated(business));

  // Listen for unlock events so card updates live
  useEffect(() => {
    const checkGating = () => {
      setIsGated(isBusinessContactGated(business));
    };
    checkGating();
    window.addEventListener('kwest_contact_unlock_changed', checkGating);
    window.addEventListener('storage', checkGating);
    return () => {
      window.removeEventListener('kwest_contact_unlock_changed', checkGating);
      window.removeEventListener('storage', checkGating);
    };
  }, [business]);

  const whatsappUrl = getWhatsAppChatUrl(
    business.whatsapp || business.phone,
    `Hello ${business.name}, I saw your listing on KWEST Directory and would like to make an inquiry.`
  );

  const phoneTelUri = formatKenyanPhoneForTel(business.phone);

  const handleWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGated) {
      e.preventDefault();
      trackBusinessInteraction(business.id, 'view');
      if (onUnlockContact) {
        onUnlockContact(business);
      } else {
        onViewDetails(business);
      }
      return;
    }
    trackBusinessInteraction(business.id, 'whatsapp');
  };

  const handlePhone = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGated) {
      e.preventDefault();
      trackBusinessInteraction(business.id, 'view');
      if (onUnlockContact) {
        onUnlockContact(business);
      } else {
        onViewDetails(business);
      }
      return;
    }
    trackBusinessInteraction(business.id, 'phone');
  };

  const handleDetails = () => {
    trackBusinessInteraction(business.id, 'view');
    onViewDetails(business);
  };

  const heroImageUrl =
    business.heroImage && business.heroImage.trim() !== ''
      ? business.heroImage
      : '/hero.webp';

  // Compact layout (used when 2-column mobile grid is selected, showing ~4 businesses at once)
  if (isCompact) {
    return (
      <div
        id={`business-card-${business.id}`}
        onClick={handleDetails}
        className="group bg-white rounded-2xl border border-stone-200 hover:border-[#630303]/50 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col overflow-hidden font-sans cursor-pointer h-full"
      >
        {/* Compact Hero Image */}
        <div className="relative h-28 sm:h-36 w-full bg-stone-100 overflow-hidden">
          <ListingImage
            src={heroImageUrl}
            business={business}
            imageType="cover"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            decoding="async"
            width="320"
            height="144"
          />

          {/* Top Badges Overlay */}
          <div className="absolute top-2 right-2 flex items-center justify-end pointer-events-none gap-1">
            {isGated && (
              <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500 text-stone-950 shadow-xs border border-amber-300">
                <Lock className="w-2.5 h-2.5" />
                Gated
              </span>
            )}
            <VerifiedBadge
              type={business.isClaimed ? 'claimed' : business.isVerified ? 'verified' : 'unclaimed'}
              size="xs"
            />
          </div>

          {/* Rating overlay bottom-left */}
          <div className="absolute bottom-1.5 left-2 pointer-events-none">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-stone-950/75 text-white backdrop-blur-xs shadow-2xs">
              <Star className={`w-2.5 h-2.5 ${(business.rating ?? 0) > 0 ? 'fill-amber-400 text-amber-400' : 'text-stone-300'}`} />
              <span>{(business.rating ?? 0) > 0 ? business.rating.toFixed(1) : 'New'}</span>
            </span>
          </div>

          {/* Till / Housing badge bottom-right */}
          {business.mpesa && !isGated && (
            <div className="absolute bottom-1.5 right-2 pointer-events-none">
              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-700/90 text-white backdrop-blur-xs shadow-2xs">
                <CreditCard className="w-2.5 h-2.5" />
                Till
              </span>
            </div>
          )}
          {isGated && (
            <div className="absolute bottom-1.5 right-2 pointer-events-none">
              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#044E2E]/95 text-emerald-200 backdrop-blur-xs border border-emerald-500/30 shadow-2xs">
                <Building2 className="w-2.5 h-2.5 text-emerald-400" />
                KES {HOUSING_CONTACT_UNLOCK_FEE}
              </span>
            </div>
          )}
        </div>

        {/* Compact Card Content */}
        <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between">
          <div>
            {/* Category */}
            <div className="text-[10px] font-semibold text-emerald-800 uppercase tracking-wider truncate mb-0.5 flex items-center gap-1">
              <Tag className="w-2.5 h-2.5 flex-shrink-0" />
              <span className="truncate">{business.subCategory || business.category}</span>
            </div>

            {/* Business Name */}
            <h3
              title={business.name}
              className="font-display font-bold text-[#24140E] text-xs sm:text-sm group-hover:text-[#630303] transition line-clamp-1 mb-1 leading-snug"
            >
              {business.name}
            </h3>

            {/* Landmark / Zone */}
            <div className="flex items-center gap-1 text-stone-500 text-[10px] mb-2">
              <MapPin className="w-3 h-3 text-stone-400 flex-shrink-0" />
              <span className="truncate">
                {business.landmark}
                {business.customZone ? ` • ${business.customZone}` : ''}
              </span>
            </div>
          </div>

          {/* Compact Quick Actions */}
          <div
            className="pt-2 border-t border-stone-100 grid grid-cols-3 gap-1 w-full"
            onClick={(e) => e.stopPropagation()}
          >
            {isGated ? (
              <button
                type="button"
                onClick={handlePhone}
                className="col-span-3 w-full py-1.5 px-2 rounded-lg bg-transparent hover:bg-stone-50 text-amber-900 text-[10.5px] font-bold border border-amber-300 transition flex items-center justify-center gap-1 min-h-[34px] active:scale-95 cursor-pointer"
                title="Direct contact gated. Tap to reveal phone line (KES 500)"
              >
                <Lock className="w-3 h-3 text-amber-700 flex-shrink-0" />
                <span className="whitespace-nowrap">Unlock Line</span>
              </button>
            ) : (
              <>
                {business.whatsapp || business.phone ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleWhatsApp}
                    aria-label={`Chat with ${business.name} on WhatsApp`}
                    title={`Chat with ${business.name} on WhatsApp`}
                    className="w-full py-1 px-0.5 rounded-lg bg-transparent hover:bg-emerald-50/50 text-emerald-800 text-[10px] sm:text-[10.5px] font-bold border border-stone-200/90 hover:border-emerald-300 transition flex items-center justify-center gap-1 min-h-[34px] active:scale-95"
                  >
                    <WhatsAppIcon className="w-3 h-3 text-[#25D366] flex-shrink-0" />
                    <span className="whitespace-nowrap">WA</span>
                  </a>
                ) : null}

                {business.phone ? (
                  <a
                    href={`tel:${phoneTelUri}`}
                    onClick={handlePhone}
                    aria-label={`Call ${business.name}`}
                    title={`Call ${business.name}`}
                    className="w-full py-1 px-0.5 rounded-lg bg-transparent hover:bg-stone-50 text-stone-700 hover:text-stone-900 text-[10px] sm:text-[10.5px] font-bold border border-stone-200/90 hover:border-stone-400 transition flex items-center justify-center gap-1 min-h-[34px] active:scale-95"
                  >
                    <Phone className="w-3 h-3 text-stone-600 flex-shrink-0" />
                    <span className="whitespace-nowrap">Call</span>
                  </a>
                ) : null}
              </>
            )}

            {/* Quick Details Button with Eye Icon */}
            <button
              type="button"
              onClick={handleDetails}
              aria-label={`View full details for ${business.name}`}
              title="View full details"
              className="w-full py-1 px-0.5 rounded-lg bg-transparent hover:bg-rose-50/40 text-[#630303] hover:text-[#7D0404] text-[10px] sm:text-[10.5px] font-bold border border-stone-200/90 hover:border-[#630303]/40 transition flex items-center justify-center gap-1 min-h-[34px] cursor-pointer active:scale-95"
            >
              <Eye className="w-3 h-3 text-[#630303] flex-shrink-0" />
              <span className="whitespace-nowrap">View</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      id={`business-card-${business.id}`}
      className="group bg-white rounded-2xl border border-stone-200 hover:border-[#4A2518]/50 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col overflow-hidden font-sans"
    >
      {/* Main Single Photo (Hero Image Only on Card) */}
      <div className="relative h-48 w-full bg-stone-100 overflow-hidden cursor-pointer" onClick={handleDetails}>
        <ListingImage
          src={heroImageUrl}
          business={business}
          imageType="cover"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
          decoding="async"
          width="400"
          height="192"
        />

        {/* Top Badges Overlay */}
        <div className="absolute top-3 right-3 flex items-center justify-end pointer-events-none gap-1.5">
          {isGated && (
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-amber-500 text-stone-950 shadow-sm border border-amber-300">
              <Lock className="w-3 h-3" />
              Contacts Gated
            </span>
          )}
          <VerifiedBadge type={business.isClaimed ? 'claimed' : business.isVerified ? 'verified' : 'unclaimed'} size="sm" />
        </div>

        {/* M-Pesa Banner or Housing Policy Badge */}
        {business.mpesa && !isGated && (
          <div className="absolute bottom-2 left-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-700/95 text-white backdrop-blur-xs shadow-2xs">
              <CreditCard className="w-3 h-3" />
              M-Pesa {business.mpesa.type}: {business.mpesa.number}
            </span>
          </div>
        )}

        {isGated && (
          <div className="absolute bottom-2 left-3">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#044E2E]/95 text-emerald-200 backdrop-blur-xs border border-emerald-500/30 shadow-2xs">
              <Building2 className="w-3 h-3 text-emerald-400" />
              Housing Agent • KES {HOUSING_CONTACT_UNLOCK_FEE} to Reveal
            </span>
          </div>
        )}

        {/* Special Offer Pill if present */}
        {business.specialOffer && !isGated && (
          <div className="absolute bottom-2 right-3">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-md bg-[#7C2D12] text-white shadow-2xs">
              {business.specialOffer.badgeText || 'Special Offer'}
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Category & Rating */}
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                <Tag className="w-2.5 h-2.5" />
                {business.subCategory || business.category}
              </span>
              {business.operationType && business.operationType !== 'physical_shop' && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                  {business.operationType === 'home_based' && 'Home-Based'}
                  {business.operationType === 'mobile_service' && 'Mobile'}
                  {business.operationType === 'freelancer' && 'Freelancer'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 text-xs">
              <Star className={`w-3.5 h-3.5 ${(business.rating ?? 0) > 0 ? 'fill-amber-500 text-amber-500' : 'text-stone-300'}`} />
              <span className="font-bold text-[#24140E]">{(business.rating ?? 0) > 0 ? business.rating.toFixed(1) : '0.0'}</span>
              <span className="text-stone-400">({business.reviewCount ?? 0})</span>
            </div>
          </div>

          {/* Business Name */}
          <h3
            onClick={handleDetails}
            className="font-display font-bold text-[#24140E] text-base sm:text-lg group-hover:text-emerald-800 transition cursor-pointer line-clamp-1 mb-1"
          >
            {business.name}
          </h3>

          {/* Tagline / Snippet */}
          <p className="text-stone-600 text-xs line-clamp-2 leading-relaxed mb-3">
            {business.tagline || business.description}
          </p>

          {/* Landmark spot */}
          <div className="flex items-center gap-1.5 text-stone-500 text-xs mb-2">
            <MapPin className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
            <span className="truncate">
              {business.landmark}
              {business.customZone ? ` • ${business.customZone}` : ''}
            </span>
          </div>

          {/* Price Range Badge */}
          {business.priceRange && (
            <div className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
              <span>🏷️ Cost:</span>
              <span className="font-black text-emerald-950">{business.priceRange}</span>
            </div>
          )}
        </div>

        {/* Card Footer Actions */}
        <div className="pt-3 border-t border-stone-100 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            {isGated ? (
              <>
                <button
                  type="button"
                  onClick={handleWhatsApp}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold transition active:scale-95 border border-amber-200 cursor-pointer shadow-2xs"
                  title="Direct contact gated. Tap to view unlock options (KES 500)"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  <span className="truncate">WhatsApp (Gated)</span>
                </button>

                <button
                  type="button"
                  onClick={handlePhone}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold transition active:scale-95 border border-stone-300 cursor-pointer shadow-2xs"
                  title="Direct contact gated. Tap to reveal phone line (KES 500)"
                >
                  <Lock className="w-3.5 h-3.5 text-stone-600" />
                  <span className="truncate">Call (Gated)</span>
                </button>
              </>
            ) : (business.phone || business.whatsapp) ? (
              <>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleWhatsApp}
                  aria-label={`Chat with ${business.name} on WhatsApp`}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-950 text-xs font-bold transition active:scale-95 border border-emerald-300 min-h-[44px]"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={`tel:${phoneTelUri}`}
                  onClick={handlePhone}
                  aria-label={`Call ${business.name}`}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-950 text-xs font-bold transition active:scale-95 border border-sky-300 min-h-[44px]"
                >
                  <Phone className="w-3.5 h-3.5 text-sky-800" />
                  <span>Call</span>
                </a>
              </>
            ) : (
              <button
                type="button"
                onClick={handleDetails}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold border border-stone-200 min-h-[44px] cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5 text-stone-500" />
                <span>Contact Pending Owner Verification</span>
              </button>
            )}
          </div>

          {/* View Full Details Button */}
          <div className="flex items-center gap-2">
            <button
              id={`view-details-${business.id}`}
              onClick={handleDetails}
              aria-label={`View full details for ${business.name}`}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#00000f] hover:bg-[#7D0404] text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer min-h-[44px]"
            >
              <span>VIEW FULL DETAILS</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            {!business.isClaimed && (
              <button
                id={`claim-btn-${business.id}`}
                onClick={() => onClaim(business)}
                aria-label={`Claim listing for ${business.name}`}
                title={`Claim ${business.name}`}
                className="py-2.5 px-3.5 rounded-xl bg-[#630303]/10 hover:bg-[#630303]/20 text-[#630303] border border-[#630303]/30 text-xs font-bold transition flex items-center gap-1 cursor-pointer min-h-[44px]"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#630303]" />
                <span>Claim</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const BusinessCard = React.memo(BusinessCardComponent);
