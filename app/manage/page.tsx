import { redirect } from 'next/navigation';

/** Changing things now happens inside each theory. */
export default function ManagePage() {
  redirect('/forest');
}
