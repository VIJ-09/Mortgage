import { useState, useRef } from "react";
import "./AddressAutocomplete.css";

export default function AddressAutocomplete({
  value,
  onChange,
  placeholder = "Start typing an address…",
  className = "",
  required = false,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading]         = useState(false);
  const debounceTimer                 = useRef(null);

  const fetchSuggestions = async (query) => {
    if (!query || query.length < 3) { setSuggestions([]); return; }
    try {
      setLoading(true);
      const res  = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${query}`
      );
      const data = await res.json();
      setSuggestions(data.slice(0, 5));
    } catch { /* silently ignore */ }
    finally { setLoading(false); }
  };

  const handleChange = (e) => {
    const val = e.target.value;
    onChange(val);
    setSuggestions([]);
    clearTimeout(debounceTimer.current);
    if (val.length >= 3) {
      debounceTimer.current = setTimeout(() => fetchSuggestions(val), 350);
    }
  };

  const handleSelect = (displayName) => {
    onChange(displayName);
    setSuggestions([]);
  };

  return (
    <div className={`ac-wrapper ${className}`}>
      <input
        className="ac-input"
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={handleChange}
        required={required}
        autoComplete="off"
      />
      {loading && (
        <div className="ac-dropdown">
          <div className="ac-item ac-loading">Searching…</div>
        </div>
      )}
      {!loading && suggestions.length > 0 && (
        <ul className="ac-dropdown">
          {suggestions.map((s) => (
            <li
              key={s.place_id}
              className="ac-item"
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelect(s.display_name);
              }}
            >
              <span className="ac-icon">📍</span>
              {s.display_name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
