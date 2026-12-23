import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { Search, MapPin, IndianRupee, Armchair, ArrowRight, Star } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const LibraryDirectory = ({ initialState = '', title = 'Find a study library near you' }) => {
  const [filters, setFilters] = useState({ q: '', city: '', state: initialState, country: '' });
  const [locations, setLocations] = useState({ cities: [], states: [], countries: [] });
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searched, setSearched] = useState(false);

  const search = useCallback(async (f) => {
    setLoading(true);
    try {
      const res = await axios.get(`${BACKEND_URL}/api/public/libraries`, { params: f });
      setResults(res.data);
    } catch (err) {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    axios.get(`${BACKEND_URL}/api/public/locations`).then((r) => setLocations(r.data)).catch(() => {});
    search(initialState ? { state: initialState } : {});
  }, [search, initialState]);

  const onSubmit = (e) => {
    e.preventDefault();
    setSearched(true);
    search(filters);
  };

  const cheapestFee = (lib) => {
    const vals = Object.values(lib.fees || {}).filter((v) => Number(v) > 0);
    return vals.length ? Math.min(...vals) : null;
  };

  return (
    <section id="directory" data-testid="library-directory" className="bg-[#FBF9F5] py-20 px-5 sm:px-8 border-b border-[#E7E2D7]">
      <div className="max-w-[1200px] mx-auto">
        <h2 className="text-3xl sm:text-4xl font-serif font-bold mb-3">{title}</h2>
        <p className="text-[#575146] mb-8 max-w-2xl">
          Search by city, state or country and see fees, facilities, timings and live seat availability
          of every library registered with Pinslib.
        </p>

        <form onSubmit={onSubmit} data-testid="library-search-form" className="card-pad grid md:grid-cols-5 gap-4 items-end">
          <div className="md:col-span-2">
            <label className="lbl">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8373]" />
              <input data-testid="directory-search-input" className="field pl-9" value={filters.q}
                onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                placeholder="Library name, area or keyword" />
            </div>
          </div>
          <div>
            <label className="lbl">City</label>
            <input data-testid="directory-city-input" className="field" list="dir-cities" value={filters.city}
              onChange={(e) => setFilters({ ...filters, city: e.target.value })} placeholder="Any city" />
            <datalist id="dir-cities">{locations.cities.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div>
            <label className="lbl">State</label>
            <input data-testid="directory-state-input" className="field" list="dir-states" value={filters.state}
              onChange={(e) => setFilters({ ...filters, state: e.target.value })} placeholder="Any state" />
            <datalist id="dir-states">{locations.states.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div>
            <label className="lbl">Country</label>
            <input data-testid="directory-country-input" className="field" list="dir-countries" value={filters.country}
              onChange={(e) => setFilters({ ...filters, country: e.target.value })} placeholder="Any country" />
            <datalist id="dir-countries">{locations.countries.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div className="md:col-span-5 flex flex-wrap gap-3">
            <button data-testid="directory-search-btn" type="submit" className="btn-owner">
              <Search className="w-4 h-4" /> Search Libraries
            </button>
            {(searched || filters.q || filters.city || filters.state || filters.country) && (
              <button type="button" data-testid="directory-clear-btn" className="btn-outline"
                onClick={() => { setFilters({ q: '', city: '', state: '', country: '' }); setSearched(false); search({}); }}>
                Clear
              </button>
            )}
          </div>
        </form>

        <div className="mt-10">
          {loading ? (
            <p className="text-sm text-[#8C8373]">Loading libraries...</p>
          ) : results.length === 0 ? (
            <div data-testid="directory-empty" className="card-pad text-center py-14">
              <p className="font-serif text-xl font-bold mb-2">No libraries listed here yet</p>
              <p className="text-sm text-[#575146]">
                Try a different city, or ask your library owner to publish their profile from the owner console.
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm text-[#8C8373] mb-5" data-testid="directory-result-count">
                {results.length} librar{results.length === 1 ? 'y' : 'ies'} found
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {results.map((lib) => (
                  <Link key={lib.library_id} to={`/library/${lib.code}`} data-testid={`directory-card-${lib.code}`}
                    className="card overflow-hidden hover:-translate-y-0.5 transition-transform block">
                    {lib.photos?.length > 0 ? (
                      <img src={`${BACKEND_URL}/api/public/libraries/photo/${lib.photos[0].path}`} alt={lib.name}
                        className="w-full h-40 object-cover" />
                    ) : (
                      <div className="w-full h-40 bg-[#F5F0E6] flex items-center justify-center text-[#B3AA98] text-sm">
                        No photo added
                      </div>
                    )}
                    <div className="p-5 space-y-3">
                      <h3 className="text-lg font-serif font-bold leading-snug">{lib.name}</h3>
                      <p className="text-sm text-[#575146] flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-[#C2410C] mt-0.5 shrink-0" />
                        <span>{[lib.city, lib.state, lib.country].filter(Boolean).join(', ') || 'Location not set'}</span>
                      </p>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {lib.rating?.average && (
                          <span className="badge-neutral" data-testid={`rating-${lib.code}`}>
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />{lib.rating.average} ({lib.rating.count})
                          </span>
                        )}
                        {cheapestFee(lib) && (
                          <span className="badge-neutral"><IndianRupee className="w-3 h-3" />from {cheapestFee(lib)}/month</span>
                        )}
                        <span className="badge-neutral">
                          <Armchair className="w-3 h-3" />{lib.seats.available_seats} of {lib.seats.total_seats} seats free
                        </span>
                      </div>
                      {lib.facilities?.length > 0 && (
                        <p className="text-xs text-[#8C8373]">{lib.facilities.slice(0, 4).join(' · ')}</p>
                      )}
                      <span className="text-sm font-semibold text-[#C2410C] inline-flex items-center gap-1">
                        View details <ArrowRight className="w-4 h-4" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default LibraryDirectory;
