import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useParams, Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Clock, IndianRupee, Armchair, ArrowLeft, CheckCircle, ExternalLink, Star } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { PublicFooter } from '../components/PublicFooter';
import ApplyModal from '../components/ApplyModal';
import { Stars } from '../components/Stars';
import { Toaster } from 'sonner';
import { useSeo } from '../lib/seo';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const PublicLibraryPage = () => {
  const { code } = useParams();
  const [lib, setLib] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [applyOpen, setApplyOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    axios.get(`${BACKEND_URL}/api/public/libraries/${code}`)
      .then((r) => setLib(r.data))
      .catch((e) => setError(e.response?.data?.detail || 'Library not found'));
    axios.get(`${BACKEND_URL}/api/public/libraries/${code}/reviews`)
      .then((r) => setReviews(r.data))
      .catch(() => {});
  }, [code]);

  const place = lib ? [lib.city, lib.state].filter(Boolean).join(', ') : '';
  useSeo({
    title: lib ? `${lib.name}${place ? ` — Study Library in ${place}` : ''} | Pinslib` : '',
    description: lib ? `${lib.name}${place ? ` in ${place}` : ''}: fees, timings, facilities and live seat availability (${lib.seats?.available_seats ?? 0} of ${lib.seats?.total_seats ?? 0} seats free). Apply online on Pinslib.` : '',
    path: `/library/${code}`,
    jsonLd: lib ? {
      '@context': 'https://schema.org',
      '@type': 'Library',
      name: lib.name,
      url: `https://pinslib.in/library/${lib.code}`,
      ...(lib.description ? { description: lib.description } : {}),
      ...(lib.phone ? { telephone: lib.phone } : {}),
      address: {
        '@type': 'PostalAddress',
        ...(lib.address ? { streetAddress: lib.address } : {}),
        ...(lib.city ? { addressLocality: lib.city } : {}),
        ...(lib.state ? { addressRegion: lib.state } : {}),
        ...(lib.pincode ? { postalCode: lib.pincode } : {}),
        addressCountry: lib.country || 'IN',
      },
      ...(lib.rating?.average && lib.rating?.count ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: lib.rating.average, reviewCount: lib.rating.count } } : {}),
    } : null,
  });

  if (error) {
    return (
      <div className="min-h-screen bg-[#FBF9F5] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p data-testid="public-library-error" className="font-serif text-2xl font-bold">{error}</p>
        <Link to="/" className="btn-owner"><ArrowLeft className="w-4 h-4" /> Back to directory</Link>
      </div>
    );
  }

  if (!lib) return <div className="min-h-screen bg-[#FBF9F5] p-10 text-[#8C8373]">Loading library...</div>;

  const fees = Object.entries(lib.fees || {}).filter(([, v]) => Number(v) > 0);

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1E1A15]" data-testid="public-library-page">
      <header className="app-header">
        <Link data-testid="public-brand-home-link" to="/" className="flex items-center gap-3">
          <BrandLogo testId="public-library-brand-logo" />
          <span data-testid="public-brand-name" className="text-xl font-serif font-bold tracking-tight">Pinslib</span>
        </Link>
        <Link data-testid="public-join-top" to={`/login?mode=register&code=${lib.code}`} className="btn-outline hidden sm:inline-flex">I have an account</Link>
        <button data-testid="public-apply-top" onClick={() => setApplyOpen(true)} className="btn-owner">Apply to this library</button>
      </header>

      <div className="max-w-[1100px] mx-auto px-5 sm:px-8 py-10 space-y-10">
        <Link to="/#directory" className="text-sm text-[#575146] hover:text-[#C2410C] inline-flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> All libraries
        </Link>

        <div className="space-y-4">
          <h1 className="text-4xl sm:text-5xl font-serif font-bold leading-tight">{lib.name}</h1>
          <p className="text-[#575146] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#C2410C]" />
            {[lib.address, lib.city, lib.state, lib.country, lib.pincode].filter(Boolean).join(', ')}
          </p>
          <div className="flex flex-wrap gap-2">
            <span className="badge-neutral font-mono">Code {lib.code}</span>
            <span className="badge-neutral"><Armchair className="w-3.5 h-3.5" />{lib.seats.available_seats} of {lib.seats.total_seats} seats free</span>
            {lib.opens_at && lib.closes_at && (
              <span className="badge-neutral"><Clock className="w-3.5 h-3.5" />{lib.opens_at} – {lib.closes_at}</span>
            )}
            {lib.rating?.average && (
              <span className="badge-neutral" data-testid="public-rating">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />{lib.rating.average} · {lib.rating.count} review{lib.rating.count === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>

        {lib.photos?.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {lib.photos.map((p) => (
              <img key={p.photo_id} src={`${BACKEND_URL}/api/public/libraries/photo/${p.path}`} alt={lib.name}
                className="w-full h-56 object-cover rounded-2xl border border-[#E7E2D7]" />
            ))}
          </div>
        )}

        {lib.description && (
          <div className="card-pad">
            <h2 className="text-lg font-semibold mb-2">About this library</h2>
            <p className="text-[#575146] leading-relaxed whitespace-pre-line">{lib.description}</p>
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card-pad">
            <h2 className="text-lg font-semibold mb-4">Monthly Fees & Seats</h2>
            {fees.length === 0 ? (
              <p className="text-sm text-[#8C8373]">Fees not published. Contact the library for details.</p>
            ) : (
              <div className="space-y-3" data-testid="public-fees">
                {fees.map(([shift, amount]) => (
                  <div key={shift} className="flex justify-between items-center pb-3 border-b border-[#E7E2D7] last:border-0">
                    <div>
                      <p className="font-medium">{shift} Shift</p>
                      <p className="text-xs text-[#8C8373]">
                        {lib.seats.by_shift?.[shift]?.available ?? 0} of {lib.seats.by_shift?.[shift]?.total ?? 0} seats available
                      </p>
                    </div>
                    <span className="text-lg font-serif font-bold text-[#C2410C] inline-flex items-center">
                      <IndianRupee className="w-4 h-4" />{amount}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-pad">
            <h2 className="text-lg font-semibold mb-4">Facilities</h2>
            {lib.facilities?.length ? (
              <div className="grid grid-cols-2 gap-2" data-testid="public-facilities">
                {lib.facilities.map((f) => (
                  <p key={f} className="text-sm text-[#575146] flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> {f}
                  </p>
                ))}
              </div>
            ) : <p className="text-sm text-[#8C8373]">Facilities not listed yet.</p>}
          </div>
        </div>

        <div className="card-pad space-y-4">
          <h2 className="text-lg font-semibold">Contact & Visit</h2>
          <div className="flex flex-wrap gap-6 text-sm text-[#575146]">
            {lib.phone && <span className="flex items-center gap-2"><Phone className="w-4 h-4 text-[#C2410C]" />{lib.phone}</span>}
            {lib.contact_email && <span className="flex items-center gap-2"><Mail className="w-4 h-4 text-[#C2410C]" />{lib.contact_email}</span>}
            {lib.maps_link && (
              <a data-testid="public-maps-link" href={lib.maps_link} target="_blank" rel="noreferrer"
                className="flex items-center gap-2 text-[#C2410C] font-semibold">
                <ExternalLink className="w-4 h-4" /> Open in Google Maps
              </a>
            )}
          </div>
          <Link data-testid="public-join-btn" to={`/login?mode=register&code=${lib.code}`} className="btn-outline">
            Already registered? Sign in
          </Link>
          <button data-testid="public-apply-btn" onClick={() => setApplyOpen(true)} className="btn-student ml-3">
            Apply to join this library
          </button>
        </div>

        <div className="card-pad space-y-5" data-testid="public-reviews">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <h2 className="text-lg font-semibold">Student Reviews</h2>
            {lib.rating?.average && (
              <span className="flex items-center gap-2 text-sm"><Stars value={lib.rating.average} /> <strong>{lib.rating.average}</strong>
                <span className="text-[#8C8373]">({lib.rating.count})</span></span>
            )}
          </div>
          {reviews.length === 0 ? (
            <p className="text-sm text-[#8C8373]">No reviews yet. Only approved members of this library can post a review.</p>
          ) : (
            <div className="space-y-4">
              {reviews.map((r) => (
                <div key={r.review_id} className="pb-4 border-b border-[#E7E2D7] last:border-0 space-y-2">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <span className="flex items-center gap-3"><Stars value={r.rating} />
                      <span className="text-sm font-medium">{r.user_name}</span></span>
                    <span className="text-xs text-[#8C8373]">{new Date(r.created_at).toLocaleDateString()}</span>
                  </div>
                  {r.comment && <p className="text-sm text-[#575146]">{r.comment}</p>}
                  {r.owner_reply && (
                    <p className="text-sm text-[#575146] bg-[#FFF7ED] border border-[#FFEDD5] rounded-lg p-3">
                      <strong className="text-[#C2410C]">Owner: </strong>{r.owner_reply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {applyOpen && <ApplyModal library={lib} onClose={() => setApplyOpen(false)} />}
      <Toaster theme="light" position="bottom-right" />
      <PublicFooter testId="public-library-footer" />
    </div>
  );
};

export default PublicLibraryPage;
