import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Gate } from './Guard';

let auth: any;
vi.mock('@/lib/auth', () => ({ useAuth: () => auth }));

const renderGate = (props: any) => render(<MemoryRouter><Gate {...props}><p>secret</p></Gate></MemoryRouter>);

describe('Gate', () => {
  it('shows the page when the module is on and a permission matches', () => {
    auth = { isSuper: false, hasModule: () => true, can: (...p: string[]) => p.includes('inventory.view') };
    renderGate({ module: 'inventory', perms: ['inventory.view', 'inventory.catalog'] });
    expect(screen.getByText('secret')).toBeInTheDocument();
  });
  it('blocks when the module is disabled for the enterprise', () => {
    auth = { isSuper: false, hasModule: () => false, can: () => true };
    renderGate({ module: 'billing', perms: ['billing.view'] });
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
    expect(screen.getByText(/don't have access/i)).toBeInTheDocument();
  });
  it('blocks without a matching permission, and keeps superadmin pages superadmin-only', () => {
    auth = { isSuper: false, hasModule: () => true, can: () => false };
    renderGate({ perms: ['x.y'] });
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
    renderGate({ superOnly: true });
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
  });
});
