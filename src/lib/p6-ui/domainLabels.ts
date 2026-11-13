const domains:Record<string,string>={admin:"Administration",profile:"Profil",pilotage:"Pilotage",commerce:"Commerce",projects:"Projets",resources:"Ressources",hr:"Ressources humaines",quality:"Qualité",finance:"Finance",documents:"Documents",subscriptions:"Abonnements",security:"Sécurité",audit:"Audit",privacy:"Confidentialité"};
const domainsEn:Record<string,string>={admin:"Administration",profile:"Profile",pilotage:"Management",commerce:"Sales",projects:"Projects",resources:"Resources",hr:"Human resources",quality:"Quality",finance:"Finance",documents:"Documents",subscriptions:"Subscriptions",security:"Security",audit:"Audit",privacy:"Privacy"};
export function domainLabel(key:string):string;
export function domainLabel(key:string,locale:'fr'|'en'|'es'):string;
export function domainLabel(key:string,locale:'fr'|'en'|'es'='fr'){return (locale==='en'?domainsEn:domains)[key] ?? (locale==='en'?"Domain not provided":"Domaine non renseigné");}
const scopes:Record<string,string>={tenant:"Organisation",project:"Projets",lot:"Lots",client:"Clients",supplier:"Fournisseurs",contract:"Contrats",opportunity:"Opportunités",risk:"Risques",audit:"Audits",action:"Actions",deliverable:"Livrables",document:"Documents",planning:"Planning",budget:"Budgets",cost:"Coûts",reporting:"Rapports"};
const scopesEn:Record<string,string>={tenant:"Organization",project:"Projects",lot:"Work packages",client:"Clients",supplier:"Suppliers",contract:"Contracts",opportunity:"Opportunities",risk:"Risks",audit:"Audits",action:"Actions",deliverable:"Deliverables",document:"Documents",planning:"Planning",budget:"Budgets",cost:"Costs",reporting:"Reports"};
export function scopeLabel(key:string):string;
export function scopeLabel(key:string,locale:'fr'|'en'|'es'):string;
export function scopeLabel(key:string,locale:'fr'|'en'|'es'='fr'){return (locale==='en'?scopesEn:scopes)[key.split(":")[0]] ?? (locale==='en'?"Assigned scope":"Périmètre attribué");}
