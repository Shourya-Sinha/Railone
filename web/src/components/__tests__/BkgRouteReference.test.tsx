import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BkgRouteReference } from '../BkgRouteReference';

describe('BKG route reference', () => {
  it('labels fare amounts as estimates and separates them from unverified railway mileage', () => {
    render(<BkgRouteReference />);

    expect(screen.getByRole('heading', { name: /BKG fare, distance & local-service reference/i })).toBeInTheDocument();
    expect(screen.getByText('₹10')).toBeInTheDocument();
    expect(screen.getByText('₹35')).toBeInTheDocument();
    expect(screen.getByText('₹50')).toBeInTheDocument();
    expect(screen.getByText(/geographic demo estimate, not rail mileage or chargeable distance/i)).toBeInTheDocument();
  });

  it('shows only the verified ECR pair corridors and warns that stops and timings are not verified', () => {
    render(<BkgRouteReference />);

    const listItems = screen.getAllByRole('listitem').map((item) => item.textContent ?? '');
    expect(listItems).toContain('63339 / 63340 · RGD–DNR–RGD');
    expect(listItems).toContain('63261 / 63262 · FUT–BXR–FUT');
    expect(screen.getByText(/does not verify intermediate stops, days or times, and does not confirm a call at BKG/i)).toBeInTheDocument();
  });

  it('links to the official fare, ECR service and enquiry sources', () => {
    render(<BkgRouteReference />);

    expect(screen.getByRole('link', { name: /Railway Board fare circular/i })).toHaveAttribute(
      'href',
      'https://indianrailways.gov.in/railwayboard/uploads/directorate/traffic_comm/Comm_Cir_2025/CC_24_2025.pdf',
    );
    expect(screen.getByRole('link', { name: /ECR Danapur operating page/i })).toHaveAttribute(
      'href',
      'https://ecr.indianrailways.gov.in/view_section.jsp?fontColor=pink&backgroundColor=black&lang=0&id=0%2C6%2C335%2C418',
    );
    expect(screen.getByRole('link', { name: /Indian Railways fare enquiry/i })).toHaveAttribute(
      'href',
      'https://www.indianrail.gov.in/enquiry/FARE/FareEnquiry.html?locale=en',
    );
  });
});
