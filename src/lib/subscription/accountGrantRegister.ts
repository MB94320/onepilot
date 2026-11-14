import {resourcePagedCollection, type ResourcePage} from '../hr/resourcePagedCollection.ts';

type PersonalGrantReference = {
  id: string;
  organization_id: string;
  user_id: string | null;
};

export async function readAccountGrantRegister<T extends PersonalGrantReference>(
  read: (from: number, to: number) => PromiseLike<ResourcePage<T>>,
  organizationId: string,
  userId: string,
) {
  try {
    const grants = await resourcePagedCollection(read, grant => grant.id);
    if (grants.some(grant => grant.organization_id !== organizationId || grant.user_id !== userId)) {
      return {grants: [], grantsComplete: false};
    }
    return {grants, grantsComplete: true};
  } catch {
    return {grants: [], grantsComplete: false};
  }
}
