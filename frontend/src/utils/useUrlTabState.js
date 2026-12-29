import { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Syncs a tab, sub-tab, or step state with a URL query parameter so browser Back/Forward navigation works across internal views.
 */
export function useUrlTabState(paramName, defaultValue, validValues = null) {
  const location = useLocation();
  const navigate = useNavigate();
  const isNumeric = typeof defaultValue === 'number';

  const resolveValue = useCallback(
    (raw) => {
      if (raw === null || raw === undefined || raw === '') return defaultValue;
      const parsed = isNumeric ? Number(raw) : String(raw);
      if (isNumeric && Number.isNaN(parsed)) return defaultValue;
      if (Array.isArray(validValues) && !validValues.includes(parsed)) return defaultValue;
      return parsed;
    },
    [defaultValue, isNumeric, validValues]
  );

  const [value, _setValue] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return resolveValue(params.get(paramName));
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const next = resolveValue(params.get(paramName));
    _setValue((prev) => (prev === next ? prev : next));
  }, [location.search, paramName, resolveValue]);

  const setValue = useCallback(
    (nextOrUpdater, options = {}) => {
      const nextRaw = typeof nextOrUpdater === 'function' ? nextOrUpdater(value) : nextOrUpdater;
      const resolved = resolveValue(nextRaw);
      _setValue(resolved);

      const params = new URLSearchParams(location.search);
      if (resolved === defaultValue) {
        params.delete(paramName);
      } else {
        params.set(paramName, String(resolved));
      }
      const nextSearch = params.toString() ? `?${params.toString()}` : '';
      if (location.search !== nextSearch) {
        navigate(`${location.pathname}${nextSearch}`, options);
      }
    },
    [value, defaultValue, paramName, resolveValue, location.pathname, location.search, navigate]
  );

  return [value, setValue, _setValue];
}
