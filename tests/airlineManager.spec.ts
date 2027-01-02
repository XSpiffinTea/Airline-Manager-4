import { test } from '@playwright/test';
import { GeneralUtils } from '../utils/general.utils';
import { FuelUtils } from '../utils/fuel.utils';
import { CampaignUtils } from '../utils/campaign.utils';
import { FleetUtils } from '../utils/fleet.utils';
import { MaintenanceUtils } from '../utils/maintenance.utils';
import * as fs from 'fs';
import * as path from 'path';

require('dotenv').config();

// The run starts with a monthly log check and login. The last section
// sets the order for fuel, maintenance, marketing and departures.
test('All Operations', async ({ page }) => {
  // Allow time for the pauses between browser actions, including a reputation campaign purchase.
  test.setTimeout(240000);

  // On the first day of each UTC month, write the marker once. CI handles the commit.
  const today = new Date();
  const utcDayOfMonth = today.getUTCDate();

  if (utcDayOfMonth === 1) {
    const currentMonthKey = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, '0')}`;
    const logFilePath = path.join(__dirname, '../last-commit.txt'); 

    let hasMonthlyMarker = false;

    if (fs.existsSync(logFilePath)) {
      const logContents = fs.readFileSync(logFilePath, 'utf8');
      if (logContents.includes(currentMonthKey)) {
        hasMonthlyMarker = true;
      }
    }

    if (!hasMonthlyMarker) {
      console.log(`[Keepalive] Writing the monthly marker for ${currentMonthKey}.`);
      const newLogContents = `Last Successful Keepalive Commit: ${currentMonthKey} (Executed at: ${today.toISOString()} WIB/UTC)\n`;
      fs.writeFileSync(logFilePath, newLogContents, 'utf8');
      console.log("[Keepalive] Updated last-commit.txt. The workflow handles the commit and push.");
    } else {
      console.log(`[Keepalive] Skipping update. The marker already exists for ${currentMonthKey}.`);
    }
  } else {
    console.log(`[Keepalive] Skipping update on day ${utcDayOfMonth} of the month (UTC).`);
  }

  const fuelUtils = new FuelUtils(page);
  const generalUtils = new GeneralUtils(page);
  const campaignUtils = new CampaignUtils(page);
  const fleetUtils = new FleetUtils(page);
  const maintenanceUtils = new MaintenanceUtils(page);

  // Click above the map controls to dismiss the open panel.
  const clickBlankSpaceTop = async () => {
    console.log('Closing the menu by clicking above the map controls.');
    const randomX = Math.floor(Math.random() * (600 - 200 + 1) + 200);
    const randomY = Math.floor(Math.random() * (30 - 15 + 1) + 15);
    
    await GeneralUtils.humanMouseMove(page, randomX, randomY);
    await GeneralUtils.randomSleep(150, 400);
    
    // Vary how long the mouse button stays down before releasing it.
    await page.mouse.down();
    await GeneralUtils.randomSleep(80, 180);
    await page.mouse.up();
  };

  // These map buttons open the panels used throughout the run.
  const menuTiles = {
    fuel: page.locator('#mapMaint > img').first(),
    maintenance: page.locator('div:nth-child(4) > #mapMaint > img'),
    campaign: page.locator('div:nth-child(5) > #mapMaint > img'),
    depart: page.locator('#mapRoutes').getByRole('img')
  };

  // After a timeout, open a different panel briefly, then retry the original panel once.
  const triggerRandomMenuPoke = async (currentMenuKey: string) => {
    const keys = Object.keys(menuTiles).filter(key => key !== currentMenuKey);
    const randomKey = keys[Math.floor(Math.random() * keys.length)];
    
    console.log(`[Anti-Freeze] Briefly opening [${randomKey}] before retrying.`);
    await clickBlankSpaceTop();
    await GeneralUtils.randomSleep(1000, 1800);
    
    // Open and close the other panel without starting any work there.
    await GeneralUtils.moveAndClick(page, menuTiles[randomKey]);
    await GeneralUtils.randomSleep(2000, 3500);
    
    await clickBlankSpaceTop();
    await GeneralUtils.randomSleep(1200, 2000);
  };

  // Sign in once and give the map time to load before using its buttons.
  await generalUtils.login(page);
  await GeneralUtils.randomSleep(5000, 8000);

  const runFuel = async (attempt = 1) => {
    console.log(`[Task] Starting fuel and CO2 purchases (attempt ${attempt}).`);
    const currentBalance = await fuelUtils.getCurrentBalance();
    console.log('[Task] Current account balance before opening Fuel: ' + currentBalance);

    // Fuel and CO2 share a panel. The purchase field tells us the fuel tab is ready.
    await GeneralUtils.moveAndClick(page, menuTiles.fuel);
    await GeneralUtils.randomSleep(2000, 4000);

    try {
      await page.getByPlaceholder('Amount to purchase').waitFor({ state: 'visible', timeout: 8000 });
    } catch (error) {
      console.log('[Task] The fuel panel did not open in time.');
      if (attempt < 2) {
        await triggerRandomMenuPoke('fuel');
        await runFuel(attempt + 1);
        return;
      } else {
        throw new Error('The fuel panel failed to load after one retry.');
      }
    }
    
    await fuelUtils.buyFuel();
    await GeneralUtils.randomSleep(1500, 3000);

    // Switch tabs before reading CO2 prices and storage space.
    const co2TabButton = page.getByRole('button', { name: ' Co2' });
    await GeneralUtils.moveAndClick(page, co2TabButton);
    await GeneralUtils.randomSleep(2000, 4000);
    
    await fuelUtils.buyCo2();
    await GeneralUtils.randomSleep(1500, 3000);

    await clickBlankSpaceTop();
    console.log('[Task] Finished the fuel and CO2 checks.');
  };

  const runMaintenance = async (attempt = 1) => {
    console.log(`[Task] Starting aircraft checks and repairs (attempt ${attempt}).`);
    await clickBlankSpaceTop();
    await GeneralUtils.randomSleep(1000, 1800);

    // Wait for Plan to appear before scheduling checks or repairs.
    await GeneralUtils.moveAndClick(page, menuTiles.maintenance);

    try {
      await page.getByRole('button', { name: ' Plan' }).waitFor({ state: 'visible', timeout: 15000 });
    } catch (error) {
      console.log('[Task] The maintenance panel did not open in time.');
      if (attempt < 2) {
        await triggerRandomMenuPoke('maintenance');
        await runMaintenance(attempt + 1);
        return;
      } else {
        throw new Error('The maintenance panel failed to load after one retry.');
      }
    }

    await GeneralUtils.randomSleep(1200, 2200);
    // Schedule A-checks by hours remaining, then repairs by wear percentage.
    await maintenanceUtils.checkPlanes();
    await GeneralUtils.randomSleep(2000, 4000);
    
    await maintenanceUtils.repairPlanes();
    await GeneralUtils.randomSleep(2000, 4000);

    await clickBlankSpaceTop();
    console.log('[Task] Finished maintenance.');
  };

  const runCampaign = async (attempt = 1) => {
    console.log(`[Task] Checking marketing campaigns before departure (attempt ${attempt}).`);
    
    await GeneralUtils.moveAndClick(page, menuTiles.campaign);
    await GeneralUtils.randomSleep(2500, 4500);

    // The Marketing button appears inside the campaign panel once it opens.
    try {
      await page.getByRole('button', { name: ' Marketing' }).waitFor({ state: 'visible', timeout: 8000 });
    } catch (error) {
      console.log('[Task] The campaign panel did not open in time.');
      if (attempt < 2) {
        await triggerRandomMenuPoke('campaign');
        await runCampaign(attempt + 1);
        return;
      } else {
        throw new Error('The campaign panel failed to load after one retry.');
      }
    }
    
    await campaignUtils.createCampaign();
    await GeneralUtils.randomSleep(1500, 3000);

    await clickBlankSpaceTop();
    console.log('[Task] Finished checking marketing campaigns.');
  };

  const runDepart = async () => {
    console.log('[Task] Starting Depart All.');
    
    await GeneralUtils.moveAndClick(page, menuTiles.depart);
    
    // Allow the route panel to finish opening.
    await GeneralUtils.randomSleep(4000, 6000);

    // Return to the map even if the departure step fails.
    try {
      await fleetUtils.departPlanes();
      await GeneralUtils.randomSleep(2000, 4000);
    } catch (error) {
      console.log('[Task] An error interrupted the departure step. Continuing.');
    }

    await clickBlankSpaceTop();
    console.log('[Task] Finished the departure step.');
  };

  // Shuffle only fuel and maintenance so marketing always runs just before departure.
  const initialTasks = [runFuel, runMaintenance];

  for (let i = initialTasks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [initialTasks[i], initialTasks[j]] = [initialTasks[j], initialTasks[i]];
  }

  console.log('--- Starting airline operations ---');

  for (const task of initialTasks) {
    await task();
    // Give the previous panel time to close on CI.
    await GeneralUtils.randomSleep(5000, 9000); 
  }

  // Start any missing campaigns before sending the fleet out.
  await runCampaign();
  await GeneralUtils.randomSleep(5000, 8000);

  await runDepart();

  console.log('--- Airline operations finished ---');

  await GeneralUtils.randomSleep(3000, 5000);
  page.close();
});

