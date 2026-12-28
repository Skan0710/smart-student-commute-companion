/**
 * Reads a student's Teams and OneDrive files with their own Microsoft sign-in.
 * Only names and addresses are read; no file contents, and nothing is changed.
 */
import { MICROSOFT_CLIENT_ID, MICROSOFT_TENANT_ID } from '../config';

const GRAPH = 'https://graph.microsoft.com/v1.0';
const MAX_PAGES = 5;

export const isMicrosoftConfigured = Boolean(MICROSOFT_CLIENT_ID);

// A student can approve access to their own OneDrive; class team files need the college's IT admin
export const SCOPES = {
  onedrive: ['Files.Read'],
  teams: ['Team.ReadBasic.All', 'Files.Read.All'],
};

let clientPromise = null;

/** Loaded only when the import dialog needs it, so it stays out of the main bundle. */
export function loadMicrosoftClient() {
  clientPromise ||= import('@azure/msal-browser')
    .then(async ({ PublicClientApplication }) => {
      const client = new PublicClientApplication({
        auth: {
          clientId: MICROSOFT_CLIENT_ID,
          authority: `https://login.microsoftonline.com/${MICROSOFT_TENANT_ID}`,
          redirectUri: `${window.location.origin}/ms-redirect.html`,
        },
        // The library keeps its msal.* keys here, and they go when the tab closes
        cache: { cacheLocation: 'sessionStorage' },
      });
      await client.initialize();
      return client;
    })
    .catch((err) => {
      clientPromise = null;
      throw err;
    });
  return clientPromise;
}

/** A token for `scopes`, opening Microsoft's sign-in window only if one is needed. */
export async function signInForToken(scopes) {
  const client = await loadMicrosoftClient();
  const account = client.getActiveAccount() || client.getAllAccounts()[0];
  if (account) {
    try {
      return (await client.acquireTokenSilent({ scopes, account })).accessToken;
    } catch {
      // New permissions or an expired session: ask in the window below
    }
  }
  // The library can't tell that its window was closed, so a new attempt replaces the one still waiting
  const request = account ? { scopes, account } : { scopes, prompt: 'select_account' };
  const result = await client.acquireTokenPopup({ ...request, overrideInteractionInProgress: true });
  client.setActiveAccount(result.account);
  return result.accessToken;
}

async function graphList(path, token) {
  const items = [];
  let url = `${GRAPH}${path}`;
  for (let page = 0; url && page < MAX_PAGES; page += 1) {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw Object.assign(new Error(`Microsoft Graph answered ${response.status}`), { status: response.status });
    const body = await response.json();
    items.push(...(body.value || []));
    url = body['@odata.nextLink'];
  }
  return items;
}

export async function listTeams(token) {
  const teams = await graphList('/me/joinedTeams?$select=id,displayName', token);
  return teams.map((team) => ({ id: team.id, name: team.displayName, isTeam: true })).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * @param {string} token
 * @param {{teamId?: string, driveId?: string, itemId?: string}} [folder] - omit for the top of OneDrive
 */
export async function listFolder(token, folder = {}) {
  const { teamId, driveId, itemId } = folder;
  let base = '/me/drive/root/children';
  if (itemId) base = `/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}/children`;
  else if (teamId) base = `/groups/${encodeURIComponent(teamId)}/drive/root/children`;

  const items = await graphList(`${base}?$select=id,name,webUrl,file,folder,parentReference&$top=200`, token);
  return items
    .filter((item) => item.file || item.folder)
    .map((item) => ({
      id: item.id,
      name: item.name,
      url: item.webUrl,
      isFolder: Boolean(item.folder),
      driveId: item.parentReference?.driveId,
    }))
    .sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}
