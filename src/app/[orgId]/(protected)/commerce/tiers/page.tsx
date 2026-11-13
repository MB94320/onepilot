import ThirdPartiesPage from "@/components/commerce/ThirdPartiesPage";

export default function CommerceThirdPartiesPage({
  params,
  searchParams,
}: Readonly<{ params: Promise<{ orgId: string }>; searchParams: Promise<{ role?: string; tab?: string }> }>) {
  return <ThirdPartiesPage params={params} searchParams={searchParams} />;
}
