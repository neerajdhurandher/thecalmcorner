import * as migration_20261124_094915_initial from './20261124_094915_initial';
import * as migration_20261124_122358_phase2_catalog from './20261124_122358_phase2_catalog';
import * as migration_20261202_145713_phase4_commerce from './20261202_145713_phase4_commerce';
import * as migration_20261202_145833_phase4_bundle_and_checkout from './20261202_145833_phase4_bundle_and_checkout';
import * as migration_20261202_171049_phase4_jobs_and_email from './20261202_171049_phase4_jobs_and_email';
import * as migration_20261204_132033_phase4_gift_note_settings from './20261204_132033_phase4_gift_note_settings';
import * as migration_20261204_132844_phase4_order_gift_note_regular from './20261204_132844_phase4_order_gift_note_regular';

export const migrations = [
  {
    up: migration_20261124_094915_initial.up,
    down: migration_20261124_094915_initial.down,
    name: '20261124_094915_initial',
  },
  {
    up: migration_20261124_122358_phase2_catalog.up,
    down: migration_20261124_122358_phase2_catalog.down,
    name: '20261124_122358_phase2_catalog',
  },
  {
    up: migration_20261202_145713_phase4_commerce.up,
    down: migration_20261202_145713_phase4_commerce.down,
    name: '20261202_145713_phase4_commerce',
  },
  {
    up: migration_20261202_145833_phase4_bundle_and_checkout.up,
    down: migration_20261202_145833_phase4_bundle_and_checkout.down,
    name: '20261202_145833_phase4_bundle_and_checkout',
  },
  {
    up: migration_20261202_171049_phase4_jobs_and_email.up,
    down: migration_20261202_171049_phase4_jobs_and_email.down,
    name: '20261202_171049_phase4_jobs_and_email',
  },
  {
    up: migration_20261204_132033_phase4_gift_note_settings.up,
    down: migration_20261204_132033_phase4_gift_note_settings.down,
    name: '20261204_132033_phase4_gift_note_settings',
  },
  {
    up: migration_20261204_132844_phase4_order_gift_note_regular.up,
    down: migration_20261204_132844_phase4_order_gift_note_regular.down,
    name: '20261204_132844_phase4_order_gift_note_regular'
  },
];
