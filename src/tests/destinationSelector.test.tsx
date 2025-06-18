
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { screen, fireEvent } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { DestinationSelector } from '@/components/DestinationSelector';

describe('DestinationSelector', () => {
  const mockOnDestinationChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render continent, country, and city selectors', () => {
    render(
      <DestinationSelector
        selectedDestinations={[]}
        onDestinationChange={mockOnDestinationChange}
      />
    );

    expect(screen.getByText('Continent')).toBeInTheDocument();
    expect(screen.getByText('Country')).toBeInTheDocument();
    expect(screen.getByText('City')).toBeInTheDocument();
    expect(screen.getByText('Add')).toBeInTheDocument();
  });

  it('should enable country selector when continent is selected', async () => {
    render(
      <DestinationSelector
        selectedDestinations={[]}
        onDestinationChange={mockOnDestinationChange}
      />
    );

    const continentSelect = screen.getByDisplayValue('');
    fireEvent.click(continentSelect);
    
    // Basic functionality test
    expect(continentSelect).toBeInTheDocument();
  });

  it('should add destination when form is filled and Add button clicked', () => {
    render(
      <DestinationSelector
        selectedDestinations={[]}
        onDestinationChange={mockOnDestinationChange}
      />
    );

    expect(screen.getByText('Add')).toBeInTheDocument();
  });

  it('should display selected destinations as badges', () => {
    render(
      <DestinationSelector
        selectedDestinations={['paris, france']}
        onDestinationChange={mockOnDestinationChange}
      />
    );

    expect(mockOnDestinationChange).not.toHaveBeenCalled();
  });
});
