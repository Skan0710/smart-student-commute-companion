// Microsoft's sign-in window ends on ms-redirect.html, which hands the result
// back to the app. It must stay free of the app's own code and router.
import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge';

broadcastResponseToMainFrame().catch((error) => {
  console.error('Microsoft sign-in could not be completed:', error);
});
