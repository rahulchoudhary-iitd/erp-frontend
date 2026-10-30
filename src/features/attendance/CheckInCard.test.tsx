import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckInCard from './CheckInCard';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), success: vi.fn(), error: vi.fn(), can: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { get: mocks.get, post: mocks.post } }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ can: mocks.can }) }));
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: mocks.success, error: mocks.error }) }));

function show(summary: { status: string; in?: string; out?: string } = { status: 'absent' }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><CheckInCard summary={summary} /></MemoryRouter></QueryClientProvider>);
  return client;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.can.mockReturnValue(true);
  mocks.get.mockResolvedValue({ canCheckInFromApp: true, remoteCheckIn: true, sites: [] });
  mocks.post.mockResolvedValue({ ok: true });
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined });
});
afterEach(cleanup);

describe('attendance actions', () => {
  it('shows both actions and only allows check-in before arrival', async () => {
    const client = show();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check In' })).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Check Out' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Check In' }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('Checked in', undefined));
    expect(mocks.post).toHaveBeenCalledWith('/attendance/check-in', {});
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['attendance'] });
  });

  it('records checkout with location and the correct confirmation', async () => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition: (resolve: (position: unknown) => void) => resolve({ coords: { latitude: 28.6, longitude: 77.2, accuracy: 12.4 } }),
    } });
    show({ status: 'working', in: '09:00' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check Out' })).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Check In' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Check Out' }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('Checked out', undefined));
    expect(mocks.post).toHaveBeenCalledWith('/attendance/check-in', { lat: 28.6, lng: 77.2, accuracy: 12 });
  });

  it('keeps both actions disabled until the policy loads', () => {
    mocks.get.mockReturnValue(new Promise(() => {}));
    show();
    expect(screen.getByRole('button', { name: 'Check In' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Check Out' })).toBeDisabled();
  });

  it('respects biometric-only policies', async () => {
    mocks.get.mockResolvedValue({ canCheckInFromApp: false, biometric: true, policy: { name: 'Office' } });
    show({ status: 'working', in: '09:00' });
    await screen.findByText('Mark your attendance on the biometric machine.');
    expect(screen.getByRole('button', { name: 'Check In' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Check Out' })).toBeDisabled();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('shows failed punches as errors and allows retrying', async () => {
    const error = new Error('Location is required');
    mocks.post.mockRejectedValue(error);
    show({ status: 'working', in: '09:00' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check Out' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Check Out' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(error));
    expect(mocks.success).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check Out' })).toBeEnabled());
  });

  it('hides attendance actions without permission', () => {
    mocks.can.mockReturnValue(false);
    show();
    expect(screen.queryByRole('button', { name: 'Check In' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check Out' })).not.toBeInTheDocument();
    expect(mocks.get).not.toHaveBeenCalled();
  });
});
