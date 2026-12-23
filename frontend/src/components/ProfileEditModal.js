import React, { useState } from 'react';
import { Camera, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const ProfileEditModal = ({ isOpen, onClose }) => {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [pictureUrl, setPictureUrl] = useState(user?.picture || '');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await axios.put(`${BACKEND_URL}/api/auth/profile`,
        { name, picture: pictureUrl }, { withCredentials: true });
      setUser({ ...user, ...res.data });
      toast.success('Profile updated successfully');
      onClose();
    } catch (err) {
      toast.error('Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card max-w-md">
        <div className="modal-head">
          <h2 className="text-xl font-serif font-bold">Edit Profile</h2>
          <button data-testid="profile-modal-close" onClick={onClose} className="text-[#8C8373] hover:text-[#1E1A15]">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="flex justify-center">
            <div className="w-24 h-24 rounded-full overflow-hidden border border-[#E7E2D7] relative group bg-[#F5F0E6]">
              {pictureUrl ? (
                <img src={pictureUrl} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl font-bold text-[#C2410C]">
                  {name?.charAt(0) || 'U'}
                </div>
              )}
              <div className="absolute inset-0 bg-[#1E1A15]/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="w-6 h-6 text-white" />
              </div>
            </div>
          </div>

          <div>
            <label className="lbl">Display Name</label>
            <input data-testid="profile-name-input" type="text" value={name} onChange={(e) => setName(e.target.value)} className="field" required />
          </div>

          <div>
            <label className="lbl">Avatar URL (optional)</label>
            <input data-testid="profile-picture-input" type="url" value={pictureUrl} onChange={(e) => setPictureUrl(e.target.value)}
              placeholder="https://example.com/avatar.jpg" className="field" />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E7E2D7]">
            <button type="button" onClick={onClose} className="btn-outline">Cancel</button>
            <button data-testid="profile-save-btn" type="submit" disabled={loading} className="btn-owner">
              <Save className="w-4 h-4" /> Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProfileEditModal;
