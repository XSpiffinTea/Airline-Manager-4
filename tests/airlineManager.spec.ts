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
  // Allow time for the pauses between browser actions.
  test.setTimeout(180000);

  // On the first day of each UTC month, write the marker once. CI handles the commit.
  const hariIni = new Date();
  const tanggalUTC = hariIni.getUTCDate();

  if (tanggalUTC === 1) {
    const formatBulanIni = `${hariIni.getUTCFullYear()}-${String(hariIni.getUTCMonth() + 1).padStart(2, '0')}`;
    const logFilePath = path.join(__dirname, '../last-commit.txt'); 

    let sudahCommitBulanIni = false;

    if (fs.existsSync(logFilePath)) {
      const isiLog = fs.readFileSync(logFilePath, 'utf8');
      if (isiLog.includes(formatBulanIni)) {
        sudahCommitBulanIni = true;
      }
    }

    if (!sudahCommitBulanIni) {
      console.log(`[Keepalive] Sesi pertama Tanggal 1 terdeteksi. Menulis log baru untuk bulan: ${formatBulanIni}`);
      const kontenLogBaru = `Last Successful Keepalive Commit: ${formatBulanIni} (Executed at: ${hariIni.toISOString()} WIB/UTC)\n`;
      fs.writeFileSync(logFilePath, kontenLogBaru, 'utf8');
      console.log("[Keepalive] File 'last-commit.txt' berhasil diperbarui. Langkah .yml akhir yang akan melakukan push.");
    } else {
      console.log(`[Keepalive] Bot sudah menulis log sukses untuk bulan ${formatBulanIni} pada sesi sebelumnya. Melewati pembaruan file agar git bersih.`);
    }
  } else {
    console.log(`[Keepalive] Hari ini Tanggal ${tanggalUTC} UTC. Pembaruan log keepalive dilewati.`);
  }

  const fuelUtils = new FuelUtils(page);
  const generalUtils = new GeneralUtils(page);
  const campaignUtils = new CampaignUtils(page);
  const fleetUtils = new FleetUtils(page);
  const maintenanceUtils = new MaintenanceUtils(page);

  // Click above the map controls to dismiss the open panel.
  const clickBlankSpaceTop = async () => {
    console.log('Mengeklik area kosong di atas layar untuk menutup menu...');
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
    
    console.log(`[Anti-Freeze] Pancingan aktif! Membuka sekilas menu [${randomKey}] untuk me-refresh halaman...`);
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
    console.log(`[Task] Memulai Modul Bahan Bakar & CO2 (Percobaan ${attempt})...`);
    const currentBalance = await fuelUtils.getCurrentBalance();
    console.log('[Task] Current account balance before opening Fuel: ' + currentBalance);

    // Fuel and CO2 share a panel. The purchase field tells us the fuel tab is ready.
    await GeneralUtils.moveAndClick(page, menuTiles.fuel);
    await GeneralUtils.randomSleep(2000, 4000);

    try {
      await page.getByPlaceholder('Amount to purchase').waitFor({ state: 'visible', timeout: 8000 });
    } catch (error) {
      console.log('[Task] Modul Fuel gagal terbuka/freeze.');
      if (attempt < 2) {
        await triggerRandomMenuPoke('fuel');
        await runFuel(attempt + 1);
        return;
      } else {
        throw new Error('Modul Fuel tetap gagal dimuat setelah pemancingan menu.');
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
    console.log('[Task] Modul Bahan Bakar Selesai.');
  };

  const runMaintenance = async (attempt = 1) => {
    console.log(`[Task] Memulai Modul Pemeliharaan & Perbaikan Pesawat (Percobaan ${attempt})...`);
    await clickBlankSpaceTop();
    await GeneralUtils.randomSleep(1000, 1800);

    // Wait for Plan to appear before scheduling checks or repairs.
    await GeneralUtils.moveAndClick(page, menuTiles.maintenance);

    try {
      await page.getByRole('button', { name: ' Plan' }).waitFor({ state: 'visible', timeout: 15000 });
    } catch (error) {
      console.log('[Task] Modul Maintenance gagal terbuka/freeze.');
      if (attempt < 2) {
        await triggerRandomMenuPoke('maintenance');
        await runMaintenance(attempt + 1);
        return;
      } else {
        throw new Error('Modul Maintenance tetap gagal dimuat setelah pemancingan menu.');
      }
    }

    await GeneralUtils.randomSleep(1200, 2200);
    // Schedule A-checks by hours remaining, then repairs by wear percentage.
    await maintenanceUtils.checkPlanes();
    await GeneralUtils.randomSleep(2000, 4000);
    
    await maintenanceUtils.repairPlanes();
    await GeneralUtils.randomSleep(2000, 4000);

    await clickBlankSpaceTop();
    console.log('[Task] Modul Pemeliharaan Selesai.');
  };

  const runCampaign = async (attempt = 1) => {
    console.log(`[Task] Memulai Modul Kampanye Pemasaran (Sebelum Depart) (Percobaan ${attempt})...`);
    
    await GeneralUtils.moveAndClick(page, menuTiles.campaign);
    await GeneralUtils.randomSleep(2500, 4500);

    // The Marketing button appears inside the campaign panel once it opens.
    try {
      await page.getByRole('button', { name: ' Marketing' }).waitFor({ state: 'visible', timeout: 8000 });
    } catch (error) {
      console.log('[Task] Modul Kampanye gagal terbuka/freeze.');
      if (attempt < 2) {
        await triggerRandomMenuPoke('campaign');
        await runCampaign(attempt + 1);
        return;
      } else {
        throw new Error('Modul Kampanye tetap gagal dimuat setelah pemancingan menu.');
      }
    }
    
    await campaignUtils.createCampaign();
    await GeneralUtils.randomSleep(1500, 3000);

    await clickBlankSpaceTop();
    console.log('[Task] Modul Kampanye Pemasaran Selesai.');
  };

  const runDepart = async () => {
    console.log('[Task] Memulai Modul Pelepasan Armada (Depart All)...');
    
    await GeneralUtils.moveAndClick(page, menuTiles.depart);
    
    // Allow the route panel to finish opening.
    await GeneralUtils.randomSleep(4000, 6000);

    // Return to the map even if the departure step fails.
    try {
      await fleetUtils.departPlanes();
      await GeneralUtils.randomSleep(2000, 4000);
    } catch (error) {
      console.log('[Task] Eksekusi di dalam menu depart mendeteksi kondisi normal/selesai.');
    }

    await clickBlankSpaceTop();
    console.log('[Task] Modul Pelepasan Armada Selesai.');
  };

  // Shuffle only fuel and maintenance so marketing always runs just before departure.
  const initialTasks = [runFuel, runMaintenance];

  for (let i = initialTasks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [initialTasks[i], initialTasks[j]] = [initialTasks[j], initialTasks[i]];
  }

  console.log('--- Memulai Urutan Operasi Maskapai ---');

  for (const task of initialTasks) {
    await task();
    // Give the previous panel time to close on CI.
    await GeneralUtils.randomSleep(5000, 9000); 
  }

  // Start any missing campaigns before sending the fleet out.
  await runCampaign();
  await GeneralUtils.randomSleep(5000, 8000);

  await runDepart();

  console.log('--- Seluruh Operasi Sukses Dieksekusi ---');

  await GeneralUtils.randomSleep(3000, 5000);
  page.close();
});

