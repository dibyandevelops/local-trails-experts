import type { Metadata } from 'next';
import CreateOrganizationForm from '@/components/feature-components/organizations/create-organization-form';

export const metadata: Metadata = {
  title: 'Create a Local Partner profile',
  description: 'Create a Local Partner profile with an admin-verified guide account.',
};

export default function CreateOrganizationPage() {
  return <CreateOrganizationForm />;
}
