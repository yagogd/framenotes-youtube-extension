(() => {
  "use strict";

  function create(api) {
    const view = globalThis.YTXNoteView.create(api);
    const organization = globalThis.YTXNoteOrganization.create(api);
    const controller = globalThis.YTXNoteController.create(api, view, organization);

    function applyVideoRecord(record, settings) {
      organization.applyVideoRecord(record, settings, view);
    }

    return {
      ...view,
      ...organization,
      getOrganizationFields: organization.getFields,
      attach: controller.attach,
      applyVideoRecord,
    };
  }

  globalThis.YTXNoteInterface = { create };
})();
