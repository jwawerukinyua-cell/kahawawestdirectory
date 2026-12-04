import React, { useState } from 'react';
import {
  X,
  PlusCircle,
  Building,
  User,
  Phone,
  Mail,
  MapPin,
  Camera,
  CheckCircle2,
  Globe,
  CreditCard,
  Loader2,
  Upload,
  UploadCloud,
  Briefcase,
  KeyRound,
  Clock,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { Business, EstateZone, BusinessApplication, OperationType } from '../../types';
import { saveBusinessApplication, saveCustomizedBusiness, generateBusinessSlug, checkActionRateLimit } from '../../lib/supabase';
import { DEFAULT_OPENING_HOURS } from '../../data/defaultOpeningHours';
import { registerMerchantAccount } from '../../lib/merchantAuth';
import { Button } from '../ui/Button';
import { compressImageFile, validateImageFile, isGenericPlaceholderPhoto } from '../../lib/imageCompression';
import { getWhatsAppChatUrl } from '../../lib/phoneUtils';

interface ListYourBusinessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBusinessAdded?: (newBusiness: Business) => void;
  onApplicationSubmitted?: (application: BusinessApplication) => void;
}

export const ListYourBusinessModal: React.FC<ListYourBusinessModalProps> = ({
  isOpen,
  onClose,
  onBusinessAdded,
  onApplicationSubmitted,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMode, setSuccessMode] = useState(false);
  const [isRemoteSynced, setIsRemoteSynced] = useState(true);

  // Form State
  const [applicantName, setApplicantName] = useState('');
  const [applicantRole, setApplicantRole] = useState('Owner');
  const [isListingOnBehalf, setIsListingOnBehalf] = useState(false);
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerPhoneNumber, setOwnerPhoneNumber] = useState('');
  const [merchantPin, setMerchantPin] = useState('1234');

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [operationType, setOperationType] = useState<OperationType>('physical_shop');
  const [category, setCategory] = useState('food-dining');
  const [subCategory, setSubCategory] = useState('');
  const [zone, setZone] = useState<EstateZone>('Congo');
  const [customZone, setCustomZone] = useState('');
  const [landmark, setLandmark] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [facebook, setFacebook] = useState('');
  const [instagram, setInstagram] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [description, setDescription] = useState('');
  const [mpesaType, setMpesaType] = useState<'Till' | 'Paybill' | 'Pochi la Biashara' | 'Send Money'>('Till');
  const [mpesaNumber, setMpesaNumber] = useState('');
  const [mpesaAccountName, setMpesaAccountName] = useState('');
  const [priceRange, setPriceRange] = useState('');

  // 3 Photo slots: 1 Main Card Hero + 2 Additional Photos (Clean uploads without generic placeholders)
  const [photos, setPhotos] = useState<string[]>(['', '', '']);

  if (!isOpen) return null;

  const handlePhotoChange = (index: number, val: string) => {
    const updated = [...photos];
    updated[index] = val;
    setPhotos(updated);
  };

  const handleDeviceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    try {
      const updatedPhotos = [...photos];
      const maxToLoad = Math.min(files.length, 3);

      for (let i = 0; i < maxToLoad; i++) {
        const file = files[i];
        const validation = validateImageFile(file);
        if (!validation.valid) {
          alert(validation.error || 'Invalid photo format');
          continue;
        }
        const dataUrl = await compressImageFile(file, { maxWidth: 800, maxHeight: 800, quality: 0.72 });
        updatedPhotos[i] = dataUrl;
      }
      setPhotos(updatedPhotos.slice(0, 3));
    } catch (err) {
      console.error('Error reading files:', err);
      alert('Could not process selected image files.');
    }
  };

  const handleSingleSlotUpload = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    try {
      const file = files[0];
      const validation = validateImageFile(file);
      if (!validation.valid) {
        alert(validation.error || 'Invalid photo format');
        return;
      }
      const dataUrl = await compressImageFile(file, { maxWidth: 800, maxHeight: 800, quality: 0.72 });
      handlePhotoChange(index, dataUrl);
    } catch (err) {
      console.error('Error reading file for slot:', err);
      alert('Could not process selected image file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !phone || !landmark) {
      alert('Please provide the business name, phone number, and location landmark.');
      return;
    }

    // Check submission rate limit to stop bot flooding and protect database egress
    const rateLimit = checkActionRateLimit('application', 3);
    if (!rateLimit.allowed) {
      alert(rateLimit.message || 'Submission limit reached. Please wait before submitting another listing.');
      return;
    }

    setIsSubmitting(true);

    try {
      const newId = `kw-custom-${Date.now()}`;
      const slug = generateBusinessSlug(name);
      const effectiveRole = isListingOnBehalf ? 'Listing on Behalf of Owner' : applicantRole;
      const displayZone = zone === 'Other (Kahawa West Area)' && customZone.trim() ? customZone.trim() : zone;

      const validPhotos = photos.filter((p) => p && p.trim() !== '' && !isGenericPlaceholderPhoto(p));
      const heroPhoto = validPhotos[0] || '';
      const galleryPhotos = validPhotos;

      const newBusinessRecord: Business = {
        id: newId,
        slug: slug,
        name: name,
        tagline: tagline || `${name} in ${displayZone}, Kahawa West`,
        category: category,
        subCategory: subCategory || undefined,
        priceRange: priceRange ? priceRange.trim() : undefined,
        operationType: operationType,
        zone: zone,
        customZone: zone === 'Other (Kahawa West Area)' ? customZone.trim() : undefined,
        landmark: landmark,
        addressDetails: `${landmark}, ${displayZone}, Kahawa West`,
        phone: phone,
        whatsapp: whatsapp ? whatsapp.replace(/[^0-9]/g, '') : phone.replace(/[^0-9]/g, ''),
        email: email || undefined,
        isVerified: false,
        isClaimed: false,
        claimedBy: isListingOnBehalf
          ? `${applicantName || 'Manager'} (Manager)`
          : `${applicantName || 'Proprietor'} (${applicantRole})`,
        claimedAt: new Date().toISOString().split('T')[0],
        rating: 5.0,
        reviewCount: 0,
        priceLevel: 'Moderate',
        heroImage: heroPhoto,
        galleryImages: galleryPhotos,
        socialLinks: (website.trim() || facebook.trim() || instagram.trim() || tiktok.trim()) ? {
          website: website.trim() ? (website.startsWith('http') ? website.trim() : `https://${website.trim()}`) : undefined,
          facebook: facebook.trim() ? (facebook.startsWith('http') ? facebook.trim() : `https://${facebook.trim()}`) : undefined,
          instagram: instagram.trim()
            ? instagram.startsWith('http')
              ? instagram.trim()
              : instagram.startsWith('@')
              ? `https://instagram.com/${instagram.trim().slice(1)}`
              : `https://instagram.com/${instagram.trim()}`
            : undefined,
          tiktok: tiktok.trim()
            ? tiktok.startsWith('http')
              ? tiktok.trim()
              : tiktok.startsWith('@')
              ? `https://tiktok.com/@${tiktok.trim().slice(1)}`
              : `https://tiktok.com/@${tiktok.trim()}`
            : undefined,
          whatsapp: whatsapp ? whatsapp.replace(/[^0-9]/g, '') : undefined,
        } : undefined,
        description: description || `Welcome to ${name}, serving residents in ${displayZone}, Kahawa West.`,
        services: ['Local Service in Kahawa West', 'Direct Resident Support'],
        mpesa: mpesaNumber
          ? {
              type: mpesaType,
              number: mpesaNumber,
              accountName: mpesaAccountName || (name || '').toUpperCase(),
            }
          : undefined,
        openingHours: DEFAULT_OPENING_HOURS,
        createdAt: new Date().toISOString(),
      };

      const application: BusinessApplication = {
        id: newId,
        name,
        category,
        operationType,
        zone,
        customZone: zone === 'Other (Kahawa West Area)' ? customZone.trim() : undefined,
        landmark,
        phone,
        whatsapp: whatsapp ? whatsapp.replace(/[^0-9]/g, '') : phone.replace(/[^0-9]/g, ''),
        email: email || undefined,
        website: website.trim() ? (website.startsWith('http') ? website.trim() : `https://${website.trim()}`) : undefined,
        facebook: facebook.trim() ? (facebook.startsWith('http') ? facebook.trim() : `https://${facebook.trim()}`) : undefined,
        instagram: instagram.trim()
          ? instagram.startsWith('http')
            ? instagram.trim()
            : instagram.startsWith('@')
            ? `https://instagram.com/${instagram.trim().slice(1)}`
            : `https://instagram.com/${instagram.trim()}`
          : undefined,
        tiktok: tiktok.trim()
          ? tiktok.startsWith('http')
            ? tiktok.trim()
            : tiktok.startsWith('@')
            ? `https://tiktok.com/@${tiktok.trim().slice(1)}`
            : `https://tiktok.com/@${tiktok.trim()}`
          : undefined,
        socialLinks: (website.trim() || facebook.trim() || instagram.trim() || tiktok.trim()) ? {
          website: website.trim() ? (website.startsWith('http') ? website.trim() : `https://${website.trim()}`) : undefined,
          facebook: facebook.trim() ? (facebook.startsWith('http') ? facebook.trim() : `https://${facebook.trim()}`) : undefined,
          instagram: instagram.trim()
            ? instagram.startsWith('http')
              ? instagram.trim()
              : instagram.startsWith('@')
              ? `https://instagram.com/${instagram.trim().slice(1)}`
              : `https://instagram.com/${instagram.trim()}`
            : undefined,
          tiktok: tiktok.trim()
            ? tiktok.startsWith('http')
              ? tiktok.trim()
              : tiktok.startsWith('@')
              ? `https://tiktok.com/@${tiktok.trim().slice(1)}`
              : `https://tiktok.com/@${tiktok.trim()}`
            : undefined,
          whatsapp: whatsapp ? whatsapp.replace(/[^0-9]/g, '') : undefined,
        } : undefined,
        description: description || `Welcome to ${name}, serving residents in ${zone}, Kahawa West.`,
        services: ['Local Service in Kahawa West', 'Direct Resident Support'],
        mpesaType,
        mpesaNumber,
        heroImage: heroPhoto,
        galleryImages: galleryPhotos,
        applicantName,
        applicantPhone: phone,
        applicantRole: effectiveRole,
        ownerName: isListingOnBehalf ? ownerFullName.trim() : undefined,
        ownerPhone: isListingOnBehalf ? ownerPhoneNumber.trim() : undefined,
        merchantPin: merchantPin || '1234',
        status: 'pending',
        notes: isListingOnBehalf
          ? `[CONFIDENTIAL - Editorial Desk Only: Listed on Behalf of Owner: ${ownerFullName.trim()} (${ownerPhoneNumber.trim()})]`
          : undefined,
        created_at: new Date().toISOString(),
      };

      // Persist to applications queue in Supabase & local storage (Pending Editorial verification)
      const saveRes = await saveBusinessApplication(application);
      if (!saveRes.success && saveRes.error) {
        alert(saveRes.error);
        setIsSubmitting(false);
        return;
      }

      if (saveRes.id) {
        application.id = saveRes.id;
      }
      setIsRemoteSynced(Boolean(saveRes.remoteSynced));
      if (onApplicationSubmitted) {
        onApplicationSubmitted(application);
      }
      setIsSubmitting(false);
      setSuccessMode(true);
    } catch (err) {
      console.error(err);
      setIsSubmitting(false);
      alert('Error creating listing.');
    }
  };

  const zones: EstateZone[] = [
    'Congo',
    'Roundabout',
    'Jacaranda Estate',
    'Jubilee Estate',
    'Maziwa',
    'Northern Bypass',
    'Kware / Quarry',
    'Bima Road',
    'Soweto',
    'Kamae',
    'Station / Railway',
    'Mahiga',
    'Kamiti Road',
    'Kiamumbi Border',
    'Karura Estate',
    'Other (Kahawa West Area)',
  ];

  return (
    <div
      id="list-business-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
    >
      <div
        className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#2E0202] text-white p-4 sm:p-6 flex items-center justify-between flex-shrink-0 border-b border-[#4D0202]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 flex-shrink-0">
              <PlusCircle className="w-6 h-6" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider font-extrabold text-emerald-400">
                Merchant Registration Portal
              </span>
              <h2 className="text-base sm:text-xl font-bold text-white leading-snug">
                List Your Business in Kahawa West
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-stone-300 hover:text-white flex items-center justify-center transition flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {successMode ? (
          <div className="p-6 sm:p-10 text-center my-auto">
            <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4 animate-bounce">
              <Clock className="w-10 h-10" />
            </div>
            <h3 className="text-2xl font-bold text-slate-900 mb-2">Listing Submitted for Verification!</h3>
            <p className="text-slate-600 text-sm max-w-md mx-auto mb-4">
              <strong>{name}</strong> has been registered and submitted to the KWEST Editorial Review Desk. Our editorial team reviews neighborhood location and contact details before publishing to the live directory.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 px-3.5 py-1.5 rounded-full border border-amber-300">
                <Clock className="w-4 h-4 text-amber-600" /> Pending Editorial Desk Verification
              </div>
              {isRemoteSynced ? (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 px-3.5 py-1.5 rounded-full border border-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Synced to Firebase Cloud Desk
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 px-3.5 py-1.5 rounded-full border border-amber-300">
                  <Clock className="w-4 h-4 text-amber-600" /> Saved to Local Storage (Cloud Pending)
                </div>
              )}
            </div>

            {/* Seamless WhatsApp text to Editorial Desk (Option 3) */}
            <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 sm:p-5 max-w-md mx-auto mb-6 text-left shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 mt-0.5">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-bold text-emerald-950">Fast-Track via WhatsApp</h4>
                  <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                    Leave a direct note with the Editorial Desk to speed up verification and publishing of <strong>{name}</strong>.
                  </p>
                  <a
                    href={getWhatsAppChatUrl(
                      '254764405842',
                      `Hello Kahawa West Directory, I have just submitted a new listing for "${name}" (${zone}) via https://www.kahawawestdirectory.co.ke\n\nApplicant: ${applicantName} (${applicantRole})\nPhone: ${phone}\n\nPlease review and publish our listing. Thank you!`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition active:scale-98"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Send WhatsApp Note to Editorial Desk</span>
                  </a>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition"
            >
              Done &amp; Return to Directory
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5 flex-1 text-sm">
            {/* Applicant identity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Your Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder="e.g. Grace Wambui"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Your Role in Business
                </label>
                <div className="relative">
                  <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <select
                    value={applicantRole}
                    onChange={(e) => {
                      const val = e.target.value;
                      setApplicantRole(val);
                      if (val === 'Agent / Listing on Behalf of Owner') {
                        setIsListingOnBehalf(true);
                      }
                    }}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white text-xs sm:text-sm"
                  >
                    <option value="Owner">Owner / Proprietor</option>
                    <option value="Manager">General Manager</option>
                    <option value="Authorized Representative">Authorized Representative</option>
                    <option value="Partner">Business Partner</option>
                    <option value="Agent / Listing on Behalf of Owner">Agent / Listing on Behalf of Owner</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Listing on Behalf of Owner Toggle & Fields */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isListingOnBehalf}
                  onChange={(e) => setIsListingOnBehalf(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                />
                <span className="text-xs font-bold text-slate-800">
                  I am listing / managing this business on behalf of the owner
                </span>
              </label>

              {isListingOnBehalf && (
                <div className="mt-3 pt-3 border-t border-slate-200 space-y-3 animate-fadeIn">
                  <div className="p-3 rounded-xl bg-emerald-50/90 border border-emerald-300/80 text-xs text-emerald-950 flex items-start gap-2.5 shadow-2xs">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block font-bold text-emerald-900 mb-0.5">100% Confidentiality Guarantee for Business Owners:</strong>
                      <p className="text-[11px] text-emerald-800 leading-relaxed">
                        The business owner's name and contact information are strictly confidential and will <strong>ONLY</strong> be visible internally to the KWEST Editorial desk for verification. They will <strong>NEVER</strong> be displayed on the public directory or on the merchant dashboard. Visitors and customers will only see your details as manager and the business contacts you provide.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Owner's Full Name (Private - Editorial Desk Only) *
                      </label>
                      <input
                        type="text"
                        required={isListingOnBehalf}
                        value={ownerFullName}
                        onChange={(e) => setOwnerFullName(e.target.value)}
                        placeholder="e.g. Mama Mary Wanjiku"
                        className="w-full p-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Owner's Phone / WhatsApp (Private - Editorial Desk Only) *
                      </label>
                      <input
                        type="tel"
                        required={isListingOnBehalf}
                        value={ownerPhoneNumber}
                        onChange={(e) => setOwnerPhoneNumber(e.target.value)}
                        placeholder="0712 345 678"
                        className="w-full p-2 rounded-lg border border-slate-300 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 4-Digit Security PIN Setup */}
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-slate-900">
              <div className="flex items-center gap-2 mb-1.5">
                <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
                <label className="text-xs font-bold uppercase tracking-wider text-amber-900">
                  Create 4-Digit Merchant Security PIN *
                </label>
              </div>
              <p className="text-[11px] text-amber-800 mb-2.5">
                Use this 4-digit code to log in anytime to view private customer engagement analytics, update your catalog, and manage ads.
              </p>
              <div className="max-w-xs">
                <input
                  type="password"
                  maxLength={6}
                  required
                  value={merchantPin}
                  onChange={(e) => setMerchantPin(e.target.value)}
                  placeholder="e.g. 1234"
                  className="w-full p-2.5 rounded-xl border border-amber-300 bg-white font-mono text-center tracking-[0.3em] text-lg font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900"
                />
              </div>
            </div>

            {/* Business Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Business / Brand / Trade Name *
                </label>
                <div className="relative">
                  <Building className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Jacaranda Clean Water & Gas, or Kevin Electricals"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Operating Model / Work Type *
                </label>
                <select
                  value={operationType}
                  onChange={(e) => setOperationType(e.target.value as OperationType)}
                  className="w-full p-2.5 rounded-xl border border-emerald-300 bg-emerald-50/50 focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs sm:text-sm font-semibold text-emerald-950"
                >
                  <option value="physical_shop">🏢 Physical Store / Commercial Shop / Office</option>
                  <option value="home_based">🏠 Home-Based (Operates from Home / Residential Base)</option>
                  <option value="mobile_service">🚗 Mobile Service (Moves from Place to Place / Doorstep)</option>
                  <option value="freelancer">💻 Freelancer / Independent Professional</option>
                </select>
              </div>
            </div>

            {/* Price / Cost Range */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Product or Service Cost / Price Range (Optional)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-3 text-xs font-bold text-emerald-700">KES</span>
                <input
                  type="text"
                  value={priceRange}
                  onChange={(e) => setPriceRange(e.target.value)}
                  placeholder="e.g. 200 – 1,500 per item, or Free Consultation"
                  className="w-full pl-12 pr-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-medium text-xs sm:text-sm text-slate-900 bg-white"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Kenyan consumer behavior: helps residents know your service or product cost range instantly before contacting you.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {operationType === 'physical_shop' 
                    ? 'Estate Zone in Kahawa West *' 
                    : 'Residential Base Zone in Kahawa West *'}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value as EstateZone)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white text-xs sm:text-sm"
                  >
                    {zones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
                {zone === 'Other (Kahawa West Area)' && (
                  <div className="mt-2.5 p-3 rounded-xl bg-emerald-50/90 border border-emerald-300 animate-in fade-in duration-200">
                    <label className="block text-xs font-bold text-emerald-950 uppercase tracking-wider mb-1">
                      Specify Your Neighborhood / Area *
                    </label>
                    <input
                      type="text"
                      required
                      value={customZone}
                      onChange={(e) => setCustomZone(e.target.value)}
                      placeholder="e.g. Near Kiambu border, Kamiti Corner, Stage 44 bypass lane, Court 7"
                      className="w-full px-3 py-2 rounded-lg border border-emerald-400 bg-white text-xs sm:text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder:text-slate-400 font-medium"
                    />
                    <p className="text-[11px] text-emerald-800 font-medium mt-1">
                      Your business will be tagged with this neighborhood so local customers can easily find you.
                    </p>
                  </div>
                )}
                {operationType !== 'physical_shop' && zone !== 'Other (Kahawa West Area)' && (
                  <p className="text-[11px] text-emerald-700 font-medium mt-1">
                    💡 Freelancers & home-based providers: select the zone where you live/operate from.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs sm:text-sm font-medium"
                >
                  <option value="home-rentals">🏢 Housing & Rent Collecting Agents</option>
                  <option value="mama-fua-domestic">🧺 Mama Fua & Domestic Services</option>
                  <option value="home-utilities">🔥 Home & Utilities (Gas, Water, Solar)</option>
                  <option value="hardware-construction">🔧 Hardware & Construction (Fundis)</option>
                  <option value="food-fresh">🥦 Food & Fresh Groceries</option>
                  <option value="restaurants-cafes">☕ Restaurants & Cafés (Nyama Choma)</option>
                  <option value="errands-deliveries">🚚 Errands & Courier Deliveries</option>
                  <option value="professional-services">💼 Professional Services & Freelancers</option>
                  <option value="beauty-personal-care">✂️ Beauty & Personal Care (Kinyozi/Salon)</option>
                  <option value="health-wellness">💊 Health & Wellness (Pharmacies/Clinics)</option>
                  <option value="automotive">🚗 Automotive & Bodaboda Garages</option>
                  <option value="education">🎓 Education, Daycares & Tuition</option>
                  <option value="electronics-tech">📱 Electronics, Phones & Cyber</option>
                  <option value="shopping-retail">🛍️ Shopping & General Retail</option>
                  <option value="financial-services">💳 Financial & M-Pesa Agency</option>
                  <option value="churches">⛪ Churches & Faith Ministries</option>
                  <option value="fashion-clothing">👕 Fashion, Mitumba & Tailoring</option>
                  <option value="transport-travel">🚌 Transport & Matatu Saccos</option>
                  <option value="events-entertainment">🎉 Events & Entertainment</option>
                  <option value="home-garden">🌱 Home & Garden Nursery</option>
                  <option value="community-organizations">🤝 Community Groups & Associations</option>
                </select>
              </div>
            </div>

            {/* Housing & Rent Collecting Agent Notice */}
            {category === 'home-rentals' && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/40 text-amber-950">
                <div className="flex items-start gap-2.5">
                  <Building className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <strong className="block text-amber-900 font-bold">
                      Housing & Rent Collecting Agent Policy Notice
                    </strong>
                    <p className="text-amber-800 leading-relaxed">
                      Listing your housing agency or property management agency on KWEST is <strong>100% FREE</strong>. To prevent brokerage spam and ensure verified tenant safety, direct phone & WhatsApp contact lines are gated and can be activated for <strong>KES 500</strong>. You can submit your free listing right now!
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Specific Sub-Specialty / Role *
                </label>
                <input
                  type="text"
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  placeholder={
                    category === 'home-rentals'
                      ? 'e.g. Rent Collection Agency, Bedsitter/1BR Agent, Caretaker'
                      : 'e.g. Chemist, Plumber, Graphic Designer, Tutor'
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {operationType === 'physical_shop'
                    ? 'Landmark & Physical Building Spot *'
                    : 'Landmark / Service Area Description *'}
                </label>
                <input
                  type="text"
                  required
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder={
                    operationType === 'physical_shop'
                      ? 'e.g. Opposite Congo Shell, next to Equity agent'
                      : operationType === 'home_based'
                      ? 'e.g. Jacaranda Court 4 (Pick-up or doorstep delivery)'
                      : operationType === 'mobile_service'
                      ? 'e.g. Mobile across all Kahawa West zones, based in Bima'
                      : 'e.g. Remote / client site visits across Kahawa West'
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs sm:text-sm"
                />
              </div>
            </div>

            {/* Contacts & Online Presence */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Phone Number for Direct Calls *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 font-mono text-xs sm:text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  WhatsApp Contact Number
                </label>
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="0712 345 678"
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-xs sm:text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Official Website / Page (Optional)
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://yourbusiness.co.ke"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Email Address (Optional)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contact@business.co.ke"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Social Media & Business Pages (Optional) */}
            <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                  Social Pages &amp; Online Profiles (Optional)
                </span>
                <span className="text-[11px] text-slate-500">Facebook, Instagram, TikTok</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    📸 Instagram (@handle or link)
                  </label>
                  <input
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="@username or link"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    📘 Facebook Page URL
                  </label>
                  <input
                    type="text"
                    value={facebook}
                    onChange={(e) => setFacebook(e.target.value)}
                    placeholder="facebook.com/yourpage"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    🎵 TikTok (@handle or link)
                  </label>
                  <input
                    type="text"
                    value={tiktok}
                    onChange={(e) => setTiktok(e.target.value)}
                    placeholder="@username or link"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                  />
                </div>
              </div>
            </div>

            {/* M-Pesa Setup */}
            <div className="p-3.5 sm:p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="flex items-center gap-2 mb-2">
                <CreditCard className="w-4 h-4 text-emerald-700" />
                <span className="font-bold text-emerald-950 text-xs uppercase tracking-wider">
                  Lipa na M-Pesa (Optional)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                <select
                  value={mpesaType}
                  onChange={(e) => setMpesaType(e.target.value as any)}
                  className="p-2 rounded-lg border border-emerald-300 bg-white text-xs font-semibold"
                >
                  <option value="Till">Buy Goods (Till Number)</option>
                  <option value="Paybill">Paybill</option>
                  <option value="Pochi la Biashara">Pochi la Biashara</option>
                </select>
                <input
                  type="text"
                  value={mpesaNumber}
                  onChange={(e) => setMpesaNumber(e.target.value)}
                  placeholder="Till or Paybill No."
                  className="p-2 rounded-lg border border-emerald-300 bg-white text-xs font-mono font-bold"
                />
                <input
                  type="text"
                  value={mpesaAccountName}
                  onChange={(e) => setMpesaAccountName(e.target.value)}
                  placeholder="Account Name"
                  className="p-2 rounded-lg border border-emerald-300 bg-white text-xs uppercase"
                />
              </div>
            </div>

            {/* 3 Photos Section - The main and two additional photos */}
            <div className="p-3.5 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-emerald-600" />
                    <span className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                      3 Business Photos (Photo #1 is Main Card Hero, Photos #2 & #3 are Gallery)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Upload 3 photos: 1 main hero photo for search cards and 2 additional photos showcasing your work or storefront.
                  </p>
                </div>

                <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs cursor-pointer transition shadow-sm w-full sm:w-auto">
                  <UploadCloud className="w-4 h-4" />
                  <span>Choose from Gallery / Camera</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleDeviceFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* 3 Responsive Photo Slots Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {photos.slice(0, 3).map((p, idx) => (
                  <div key={idx} className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs space-y-2 flex flex-col justify-between">
                    {p && p.trim() !== '' ? (
                      <div className="relative h-28 sm:h-32 rounded-lg overflow-hidden border border-slate-300 bg-slate-100 group">
                        <img 
                          src={p} 
                          alt={`Business photo preview slot ${idx + 1}`} 
                          title={`Photo upload slot ${idx + 1}`}
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer" 
                        />
                        <span className={`absolute top-1 left-1 px-2 py-0.5 rounded text-[10px] font-bold ${idx === 0 ? 'bg-emerald-600 text-white' : 'bg-black/70 text-white'}`}>
                          {idx === 0 ? '★ 1. Main Hero' : idx === 1 ? '2. Additional Photo' : '3. Additional Photo'}
                        </span>

                        <label className="absolute inset-0 bg-black/60 text-white flex flex-col items-center justify-center gap-1 cursor-pointer opacity-0 hover:opacity-100 sm:group-hover:opacity-100 transition-opacity">
                          <Upload className="w-4 h-4" />
                          <span className="text-[10px] font-bold">Replace Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleSingleSlotUpload(idx, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    ) : (
                      <label className="relative h-28 sm:h-32 rounded-lg border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50 hover:bg-emerald-50/50 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition p-2 text-center group">
                        <div className="w-8 h-8 rounded-full bg-slate-200 group-hover:bg-emerald-100 flex items-center justify-center text-slate-500 group-hover:text-emerald-700 transition">
                          <Camera className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] font-bold text-slate-700 group-hover:text-emerald-900 leading-tight">
                          {idx === 0 ? '★ Upload Hero Photo' : `+ Add Photo #${idx + 1}`}
                        </span>
                        <span className="text-[9px] text-slate-400">
                          {idx === 0 ? 'Card cover image' : 'Optional storefront/work'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleSingleSlotUpload(idx, e)}
                          className="hidden"
                        />
                      </label>
                    )}

                    {p && p.trim() !== '' && (
                      <div className="flex items-center gap-1.5">
                        <label className="flex-1 text-center py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 font-bold text-[11px] cursor-pointer transition border border-slate-300">
                          <span>Change</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleSingleSlotUpload(idx, e)}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handlePhotoChange(idx, '')}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold transition"
                          title="Remove photo"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Description of Services & Products
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell your Kahawa West neighbors what you sell or specialize in..."
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs sm:text-sm"
              />
            </div>

            {/* Footer Buttons */}
            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition order-2 sm:order-1"
              >
                Cancel
              </button>

              <Button
                id="publish-business-btn"
                type="submit"
                variant="primary"
                size="md"
                disabled={isSubmitting}
                className="w-full sm:w-auto bg-emerald-700 hover:bg-emerald-600 text-white font-bold order-1 sm:order-2"
                icon={isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
              >
                {isSubmitting ? 'Submitting Listing...' : 'Submit Business Listing'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
