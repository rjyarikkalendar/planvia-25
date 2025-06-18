
import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Mock Supabase client
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: {
      invoke: vi.fn()
    },
    from: vi.fn(() => ({
      select: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      single: vi.fn(),
      maybeSingle: vi.fn()
    }))
  }
}));

// Mock react-router-dom
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ id: 'test-id' }),
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string; [key: string]: any }) => 
    React.createElement('a', { href: to, ...props }, children)
}));

// Mock framer-motion
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: { children: React.ReactNode; [key: string]: any }) => 
      React.createElement('div', props, children),
    h1: ({ children, ...props }: { children: React.ReactNode; [key: string]: any }) => 
      React.createElement('h1', props, children),
    p: ({ children, ...props }: { children: React.ReactNode; [key: string]: any }) => 
      React.createElement('p', props, children)
  }
}));

// Mock sonner
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn()
  }
}));

// Mock i18n
vi.mock('@/i18n', () => ({
  useLanguage: () => ({ language: 'en', t: (key: string) => key })
}));

// Add React import for global use in tests
import React from 'react';
