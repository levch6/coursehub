import { notFound } from 'next/navigation';

/** Any address the site does not have: the 404 page in the visitor's language. */
export default function UnknownPage() {
  notFound();
}
