import { ExternalLink, Info, TrainFront } from 'lucide-react';
import { Card } from '@/components/ui/Card';

const FARE_CIRCULAR_URL = 'https://indianrailways.gov.in/railwayboard/uploads/directorate/traffic_comm/Comm_Cir_2025/CC_24_2025.pdf';
const ECR_OPERATING_URL = 'https://ecr.indianrailways.gov.in/view_section.jsp?fontColor=pink&backgroundColor=black&lang=0&id=0%2C6%2C335%2C418';
const FARE_ENQUIRY_URL = 'https://www.indianrail.gov.in/enquiry/FARE/FareEnquiry.html?locale=en';

export function BkgRouteReference() {
  return (
    <Card className="p-4 md:p-5">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
        <div>
          <h2 className="text-sm font-bold text-slate-900">BKG fare, distance & local-service reference</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Read-only reference for BKG–PNC, RJPB, PNBE, DNR, FUT and BKP, in either direction. This demo does not select or check a train.
          </p>
        </div>
      </div>

      <section className="mt-4" aria-labelledby="bkg-fare-reference-title">
        <h3 id="bkg-fare-reference-title" className="text-xs font-bold uppercase tracking-wide text-slate-700">
          Indicative unreserved Second Class fare · per adult
        </h3>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[
            ['Ordinary', '₹10'],
            ['Mail/Express', '₹35'],
            ['Superfast', '₹50'],
          ].map(([label, amount]) => (
            <div key={label} className="rounded-xl bg-brand-50 px-2 py-2 text-center">
              <p className="text-[11px] font-medium leading-tight text-slate-600">{label}</p>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-brand-900">{amount}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          These are prototype estimates based on Railway Board Commercial Circular 24/2025, effective 26 Dec 2025. Ordinary uses the circular’s ₹10 minimum chargeable fare; Mail/Express uses its ₹31 Second Class base at the 50 km minimum; Superfast adds the listed ₹15 supplementary charge. The displayed ₹35/₹50 amounts use this prototype’s rounding up to the next ₹5. The route mileages have not been verified, so the minimum-band assumption is not an official route-specific quote.
        </p>
      </section>

      <section className="mt-4 rounded-xl bg-slate-50 p-3" aria-labelledby="bkg-distance-reference-title">
        <h3 id="bkg-distance-reference-title" className="text-xs font-bold text-slate-800">Rail distance</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Verified railway mileages for these station pairs are not available in the sources reviewed. The “~km” shown on the review screen is a geographic demo estimate, not rail mileage or chargeable distance, and it does not select the fare estimate for these BKG links.
        </p>
      </section>

      <section className="mt-4" aria-labelledby="bkg-local-service-title">
        <h3 id="bkg-local-service-title" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
          <TrainFront className="size-4 text-brand-700" aria-hidden /> Official ECR service-pair references
        </h3>
        <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
          <li><span className="font-bold">63339 / 63340</span> · RGD–DNR–RGD</li>
          <li><span className="font-bold">63261 / 63262</span> · FUT–BXR–FUT</li>
        </ul>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          The ECR Danapur operating-page listing identifies these MEMU pairs and their broad corridors only. It does not verify intermediate stops, days or times, and does not confirm a call at BKG. Check the official timetable before travel.
        </p>
      </section>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Official sources</h3>
        <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-brand-700">
          <li><a className="inline-flex items-center gap-1 hover:underline" href={FARE_CIRCULAR_URL} target="_blank" rel="noopener noreferrer">Railway Board fare circular <ExternalLink className="size-3" aria-hidden /></a></li>
          <li><a className="inline-flex items-center gap-1 hover:underline" href={ECR_OPERATING_URL} target="_blank" rel="noopener noreferrer">ECR Danapur operating page <ExternalLink className="size-3" aria-hidden /></a></li>
          <li><a className="inline-flex items-center gap-1 hover:underline" href={FARE_ENQUIRY_URL} target="_blank" rel="noopener noreferrer">Indian Railways fare enquiry <ExternalLink className="size-3" aria-hidden /></a></li>
        </ul>
      </div>
    </Card>
  );
}
