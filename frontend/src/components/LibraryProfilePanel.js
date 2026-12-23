import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Globe, ImagePlus, Trash2, Eye, EyeOff, Save, Sparkles } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export const FACILITY_OPTIONS = [
  'WiFi', 'Air Conditioning', 'Personal Locker', 'Drinking Water', 'RO Water',
  'Parking', 'CCTV Security', 'Power Backup', 'Separate Cabins', 'Newspapers & Magazines',
  'Washroom', 'Cafeteria', 'Discussion Room', 'Study Material', 'Printer & Photocopy',
];

const emptyProfile = {
  name: '', address: '', city: '', state: '', country: 'India', pincode: '',
  phone: '', contact_email: '', description: '', opens_at: '06:00', closes_at: '22:00',
  maps_link: '', fees: { Morning: '', Evening: '', 'Full Day': '' }, facilities: [], is_listed: false,
};

const LibraryProfilePanel = () => {
  const [profile, setProfile] = useState(emptyProfile);
  const [photos, setPhotos] = useState([]);
  const [logoPath, setLogoPath] = useState(null);
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/libraries/my`, { withCredentials: true });
      const d = res.data;
      setCode(d.code);
      setPhotos(d.photos || []);
      setLogoPath(d.logo_path || null);
      setProfile({
        ...emptyProfile,
        ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null && v !== undefined)),
        fees: { Morning: '', Evening: '', 'Full Day': '', ...(d.fees || {}) },
        facilities: d.facilities || [],
        is_listed: !!d.is_listed,
      });
    } catch (err) {
      toast.error('Failed to load library profile');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const set = (k, v) => setProfile((p) => ({ ...p, [k]: v }));

  const toggleFacility = (f) => setProfile((p) => ({
    ...p,
    facilities: p.facilities.includes(f) ? p.facilities.filter((x) => x !== f) : [...p.facilities, f],
  }));

  const save = async (e, listedOverride) => {
    if (e) e.preventDefault();
    setSaving(true);
    const fees = {};
    Object.entries(profile.fees).forEach(([k, v]) => {
      if (v !== '' && v !== null) fees[k] = parseInt(v, 10) || 0;
    });
    try {
      const res = await axios.put(`${BACKEND_URL}/api/libraries/my`, {
        ...profile,
        fees,
        is_listed: listedOverride === undefined ? profile.is_listed : listedOverride,
      }, { withCredentials: true });
      setProfile((p) => ({ ...p, is_listed: !!res.data.is_listed }));
      toast.success(res.data.is_listed ? 'Saved — your library is live in the public directory' : 'Library profile saved');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not save profile');
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await axios.post(`${BACKEND_URL}/api/libraries/my/photos`, fd, { withCredentials: true });
      setPhotos((p) => [...p, res.data]);
      toast.success('Photo added');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Photo upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const removePhoto = async (photo) => {
    try {
      await axios.delete(`${BACKEND_URL}/api/libraries/my/photos/${photo.photo_id}`, { withCredentials: true });
      setPhotos((p) => p.filter((x) => x.photo_id !== photo.photo_id));
      toast.success('Photo removed');
    } catch (err) {
      toast.error('Could not remove photo');    }
  };

  return (
    <div className="space-y-6" data-testid="library-profile-panel">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-serif font-bold">Library Profile</h2>
          <p className="text-sm text-[#8C8373] mt-1">
            This is what students see in the public directory on our home page.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {profile.is_listed
            ? <span className="badge-neutral text-emerald-800 bg-[#ECFDF5] border-emerald-200"><Eye className="w-3.5 h-3.5" /> Listed publicly</span>
            : <span className="badge-neutral"><EyeOff className="w-3.5 h-3.5" /> Not listed</span>}
          <button data-testid="toggle-listing-btn" onClick={() => save(null, !profile.is_listed)}
            disabled={saving} className={profile.is_listed ? 'btn-outline' : 'btn-owner'}>
            <Globe className="w-4 h-4" /> {profile.is_listed ? 'Hide from directory' : 'Publish to directory'}
          </button>
        </div>
      </div>

      <form onSubmit={save} className="space-y-6">
        <div className="card-pad space-y-4">
          <h3 className="font-semibold">Basics</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="lbl">Library Name</label>
              <input data-testid="profile-name" className="field" value={profile.name} onChange={(e) => set('name', e.target.value)} required />
            </div>
            <div>
              <label className="lbl">Library Code</label>
              <input className="field font-mono bg-[#F5F0E6]" value={code} readOnly />
            </div>
          </div>
          <div>
            <label className="lbl">About your library</label>
            <textarea data-testid="profile-description" rows="3" className="field" value={profile.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="Quiet AC study hall for UPSC & SSC aspirants, open from 6 AM to 10 PM..." />
          </div>
        </div>

        <div className="card-pad space-y-4">
          <h3 className="font-semibold">Location & Contact</h3>
          <div>
            <label className="lbl">Full Address</label>
            <input data-testid="profile-address" className="field" value={profile.address} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="lbl">City</label>
              <input data-testid="profile-city" className="field" value={profile.city} onChange={(e) => set('city', e.target.value)} />
            </div>
            <div>
              <label className="lbl">State</label>
              <input data-testid="profile-state" className="field" value={profile.state} onChange={(e) => set('state', e.target.value)} />
            </div>
            <div>
              <label className="lbl">Country</label>
              <input data-testid="profile-country" className="field" value={profile.country} onChange={(e) => set('country', e.target.value)} />
            </div>
            <div>
              <label className="lbl">Pincode</label>
              <input data-testid="profile-pincode" className="field" value={profile.pincode} onChange={(e) => set('pincode', e.target.value)} />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="lbl">Phone</label>
              <input data-testid="profile-phone" className="field" value={profile.phone} onChange={(e) => set('phone', e.target.value)} />
            </div>
            <div>
              <label className="lbl">Public Email</label>
              <input data-testid="profile-email" className="field" value={profile.contact_email} onChange={(e) => set('contact_email', e.target.value)} />
            </div>
            <div>
              <label className="lbl">Google Maps Link</label>
              <input data-testid="profile-maps" className="field" value={profile.maps_link}
                onChange={(e) => set('maps_link', e.target.value)} placeholder="https://maps.app.goo.gl/..." />
            </div>
          </div>
        </div>

        <div className="card-pad space-y-4">
          <h3 className="font-semibold">Timings & Monthly Fees</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="lbl">Opens At</label>
              <input data-testid="profile-opens" type="time" className="field" value={profile.opens_at} onChange={(e) => set('opens_at', e.target.value)} />
            </div>
            <div>
              <label className="lbl">Closes At</label>
              <input data-testid="profile-closes" type="time" className="field" value={profile.closes_at} onChange={(e) => set('closes_at', e.target.value)} />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {['Morning', 'Evening', 'Full Day'].map((shift) => (
              <div key={shift}>
                <label className="lbl">{shift} Fee (Rs / month)</label>
                <input data-testid={`profile-fee-${shift.replace(' ', '-').toLowerCase()}`} type="number" min="0" className="field"
                  value={profile.fees[shift] ?? ''}
                  onChange={(e) => set('fees', { ...profile.fees, [shift]: e.target.value })} />
              </div>
            ))}
          </div>
        </div>

        <div className="card-pad space-y-4">
          <h3 className="font-semibold">Facilities</h3>
          <div className="flex flex-wrap gap-2">
            {FACILITY_OPTIONS.map((f) => (
              <button key={f} type="button" data-testid={`facility-${f.replace(/\s|&/g, '-').toLowerCase()}`}
                onClick={() => toggleFacility(f)}
                className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                  profile.facilities.includes(f)
                    ? 'bg-[#FFF7ED] border-[#C2410C] text-[#C2410C] font-semibold'
                    : 'bg-white border-[#E7E2D7] text-[#575146] hover:border-[#C2410C]/40'
                }`}>
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="card-pad space-y-4" data-testid="library-logo-section">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C2410C]" />
              <h3 className="font-semibold">Logo</h3>
            </div>
            <label className="btn-outline cursor-pointer">
              <ImagePlus className="w-4 h-4" /> {logoUploading ? 'Uploading...' : logoPath ? 'Replace' : 'Upload Logo'}
              <input data-testid="logo-upload-input" type="file" accept="image/jpeg,image/png,image/webp"
                className="hidden" disabled={logoUploading}
                onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  setLogoUploading(true);
                  const fd = new FormData(); fd.append('file', f);
                  try {
                    const res = await axios.post(`${BACKEND_URL}/api/libraries/my/logo`, fd, { withCredentials: true });
                    setLogoPath(res.data.logo_path);
                    toast.success('Logo uploaded — it will appear on receipts and payslips');
                  } catch (err) { toast.error(err.response?.data?.detail || 'Logo upload failed'); }
                  finally { setLogoUploading(false); e.target.value = ''; }
                }} />
            </label>
          </div>
          <p className="text-xs text-[#8C8373]">A small square image (PNG or JPEG, under 2 MB) works best. Shown at the top of every printed receipt and payslip.</p>
          {logoPath ? (
            <div className="flex items-center gap-4">
              <img data-testid="library-logo-preview" src={`${BACKEND_URL}/api/public/libraries/photo/${logoPath}`}
                alt="Library logo" className="w-24 h-24 object-contain rounded-xl border border-[#E7E2D7] bg-white p-2" />
              <button type="button" data-testid="remove-logo-btn"
                onClick={async () => {
                  try {
                    await axios.delete(`${BACKEND_URL}/api/libraries/my/logo`, { withCredentials: true });
                    setLogoPath(null);
                    toast.success('Logo removed');
                  } catch (err) { toast.error('Could not remove logo'); }
                }}
                className="text-sm text-rose-600 hover:text-rose-700 inline-flex items-center gap-1">
                <Trash2 className="w-4 h-4" /> Remove logo
              </button>
            </div>
          ) : (
            <p className="text-sm text-[#8C8373]">No logo uploaded yet.</p>
          )}
        </div>

        <div className="card-pad space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold">Photos</h3>
            <label className="btn-outline cursor-pointer">
              <ImagePlus className="w-4 h-4" /> {uploading ? 'Uploading...' : 'Add Photo'}
              <input data-testid="photo-upload-input" type="file" accept="image/jpeg,image/png,image/webp"
                className="hidden" onChange={uploadPhoto} disabled={uploading} />
            </label>
          </div>
          {photos.length === 0 ? (
            <p className="text-sm text-[#8C8373]">No photos yet. Add a few shots of your reading hall.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {photos.map((p) => (
                <div key={p.photo_id} className="relative rounded-xl overflow-hidden border border-[#E7E2D7] group">
                  <img src={`${BACKEND_URL}/api/public/libraries/photo/${p.path}`} alt={p.caption || 'Library'}
                    className="w-full h-32 object-cover" />
                  <button type="button" data-testid={`delete-photo-${p.photo_id}`} onClick={() => removePhoto(p)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/90 text-rose-600 hover:bg-white">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button data-testid="save-profile-btn" type="submit" disabled={saving} className="btn-owner px-7 py-3">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default LibraryProfilePanel;
