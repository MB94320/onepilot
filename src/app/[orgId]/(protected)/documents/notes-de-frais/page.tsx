import LegacyFinanceRedirect, {type LegacyFinanceProps} from "@/components/finance/LegacyFinanceRedirect";

export default function Page(props:LegacyFinanceProps) {
 return <LegacyFinanceRedirect {...props} section="notes-de-frais" />;
}
