/** Domaines des adresses gratuites d'Infomaniak (my kSuite). */
const MY_KSUITE_DOMAINS = ["ik.me", "etik.com", "ikmail.com"] as const;

/**
 * Une adresse my kSuite se relie avec un mot de passe créé pour l'application, dans
 * my kSuite ; celui du Manager Infomaniak, valable pour les boîtes de domaine
 * personnel, y est refusé (Yann, 3 décembre : refus tant qu'il suivait le Manager).
 */
export function isMyKSuiteAddress(address: string): boolean {
  const domain = address.trim().toLowerCase().split("@")[1] ?? "";
  return (MY_KSUITE_DOMAINS as readonly string[]).includes(domain);
}
