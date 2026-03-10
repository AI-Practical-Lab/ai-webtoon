import React, { useEffect, useRef, useCallback } from 'react';
import { logout } from '../services/authService';
import useStore from '../store/useStore';

const AutoLogout: React.FC = () => {
  const { user, setUser } = useStore();
  // 3 hours in milliseconds
  const TIMEOUT_MS = 3 * 60 * 60 * 1000;
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const handleLogout = useCallback(() => {
    if (user) {
      console.log('Auto logout due to inactivity');
      logout();
      setUser(null);
      window.location.href = '/';
    }
  }, [user, setUser]);

  const resetTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    
    if (user) {
        timerRef.current = setTimeout(handleLogout, TIMEOUT_MS);
    }
  }, [user, handleLogout, TIMEOUT_MS]);

  useEffect(() => {
    if (!user) {
        if (timerRef.current) clearTimeout(timerRef.current);
        return;
    }

    // Initialize timer
    resetTimer();

    // Events to listen for
    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'];
    
    // Throttle the event listener to avoid performance issues
    let lastReset = Date.now();
    const handleActivity = () => {
        const now = Date.now();
        // Only reset at most once every second
        if (now - lastReset > 1000) {
            resetTimer();
            lastReset = now;
        }
    };

    events.forEach(event => {
      document.addEventListener(event, handleActivity);
    });

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      events.forEach(event => {
        document.removeEventListener(event, handleActivity);
      });
    };
  }, [user, resetTimer]);

  // Add a mechanism to detect if the component is still mounted
  useEffect(() => {
    // Log when the component mounts
    console.log('AutoLogout component mounted');
    
    // Cleanup function
    return () => {
      console.log('AutoLogout component unmounted');
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return null; // This component doesn't render anything
};

export default AutoLogout;
