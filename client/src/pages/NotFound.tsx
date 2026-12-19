import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState, PageHeader } from '../components/ui';

export default function NotFound() {
  return (<><PageHeader title="Page not found" annot="Error 404" /><EmptyState icon={Compass} title="That page is not on the chart" text="Check the address, or return to the overview." action={<Link className="btn primary" to="/">Back to dashboard</Link>} /></>);
}
