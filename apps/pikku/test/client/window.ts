import { GlobalRegistrator } from "@happy-dom/global-registrator";

/**
 * A browser's window for the tests of the viewer's pages: happy-dom's. It is
 * put in place for one file of tests and taken away after, so the tests of
 * everything else run as they always have, with no window.
 */

/** Puts the window in place, if it is not there already. */
export const openWindow = (): void => {
  if (!GlobalRegistrator.isRegistered) {
    GlobalRegistrator.register({
      settings: {
        // Nothing is fetched for the page, and it goes nowhere else. A
        // script it asks for is taken as loaded, and is never run.
        disableJavaScriptFileLoading: true,
        handleDisabledFileLoadingAsSuccess: true,
        navigation: {
          disableChildFrameNavigation: true,
          disableChildPageNavigation: true,
          disableMainFrameNavigation: true,
        },
      },
      url: "http://localhost/",
    });
    // Tells React that what changes the page is wrapped in act().
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  }
};

/** Takes the window away again. */
export const closeWindow = async (): Promise<void> => {
  if (GlobalRegistrator.isRegistered) {
    Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
    await GlobalRegistrator.unregister();
  }
};
