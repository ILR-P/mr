# Instalare pe hosting cPanel

Ghid pas cu pas pentru a urca „Tabla de joc” pe un hosting cPanel partajat.
Site-ul nu are nevoie de Node, WebSockets, cron sau queue workers pe server.
Sincronizarea între telefoane se face prin polling (o cerere mică la ~2 secunde).

---

## 0. Cerințe pe hosting

| Cerință                                                                                                     | Unde verifici                                          |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| **PHP 8.4.1 sau mai nou** (Laravel 13 + Symfony 8 din `composer.lock`)                                      | cPanel → **Select PHP Version** / **MultiPHP Manager** |
| Extensii PHP: `pdo_mysql`, `mbstring`, `openssl`, `tokenizer`, `xml`, `ctype`, `fileinfo`, `bcmath`, `intl` | cPanel → **Select PHP Version → Extensions**           |
| MySQL 5.7+ / MariaDB 10.3+                                                                                  | cPanel → **MySQL® Databases**                          |
| `mod_rewrite` (Apache/LiteSpeed)                                                                            | e activ pe aproape orice cPanel                        |

> Dacă hostingul are doar PHP 8.3, spune-mi: se poate fixa `config.platform.php = 8.3`
> în `composer.json` și se rulează `composer update`, care coboară Symfony la 7.4.

---

## 1. Pregătește arhiva (pe calculatorul tău)

În folderul proiectului:

```bash
composer package:cpanel
```

(echivalent cu `php deploy/build-cpanel.php`). Scriptul:

1. rulează `npm run build` → `public/build` (asset-urile compilate, serverul nu are nevoie de Node);
2. copiază proiectul într-un folder temporar, **fără** `node_modules`, `.env`, teste, baza SQLite locală, loguri și cache;
3. rulează `composer install --no-dev --optimize-autoloader` în copie (`vendor/` intră în arhivă, deci serverul nu are nevoie de Composer);
4. creează `dist/tabla-de-joc-<data>.zip` (~10 MB).

Proiectul tău local nu e modificat.

Mai ai nevoie de o cheie `APP_KEY`. Generează una local:

```bash
php artisan key:generate --show
```

Copiază rezultatul (`base64:...`), îl pui în `.env` pe server.

---

## 2. Creează baza de date MySQL

cPanel → **MySQL® Databases**:

1. **Create New Database**: de ex. `tabla` → devine `<cont>_tabla`.
2. **Add New User**: de ex. `tabla` cu o parolă puternică → devine `<cont>_tabla`.
3. **Add User To Database**: alege userul și baza, bifează **ALL PRIVILEGES**.

Notează numele complet al bazei, al userului și parola.

---

## 3. Urcă fișierele

### Varianta A (recomandată): Document Root pe `/public`

1. cPanel → **File Manager**. Urcă arhiva ZIP **în afara** `public_html`, de ex. în `/home/<cont>/tabla`,
   apoi folosește **Extract**.
2. Setează Document Root-ul domeniului spre `/home/<cont>/tabla/public`:
    - pentru un **subdomeniu** sau un **addon domain**: cPanel → **Domains** → **Manage** → _Document Root_ = `tabla/public`;
    - pentru **domeniul principal**, unele hostinguri permit schimbarea din **Domains**. Dacă nu se poate, folosește Varianta B.

Doar folderul `public` e expus pe web. `.env`, `vendor`, `storage` rămân inaccesibile.

### Varianta B: totul direct în `public_html`

Folosește-o când nu poți schimba Document Root-ul.

1. Extrage arhiva **direct în** `public_html` (să existe `public_html/artisan`, `public_html/public/`, `public_html/.htaccess`).
2. Fișierul `.htaccess` din rădăcina proiectului trimite intern toate cererile în `/public`.
   Fișierele sensibile (`.env`, `vendor/`, `storage/` etc.) nu pot fi descărcate din browser, pentru că orice cerere ajunge în `public/`.
3. Verifică în File Manager (**Settings → Show Hidden Files**) că `.htaccess` există în `public_html` și în `public_html/public`.

---

## 4. Creează `.env` pe server

În folderul proiectului (unde e `artisan`), copiază `.env.production.example` ca `.env`
(File Manager → **Copy**, apoi **Rename**) și editează-l:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_KEY=base64:...                # cheia generată la pasul 1
APP_URL=https://domeniul-tau.ro   # exact adresa site-ului, fără / la final

DB_CONNECTION=mysql
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=<cont>_tabla
DB_USERNAME=<cont>_tabla
DB_PASSWORD=parola-userului-mysql

SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=sync

ADMIN_EMAIL=emailul-tau@exemplu.ro
ADMIN_PASSWORD=o-parola-lunga-si-sigura
```

> `APP_URL` trebuie să fie corect: din el se construiesc linkurile și codurile QR ale echipelor.

---

## 5. Permisiuni

În File Manager → click dreapta → **Change Permissions**:

- `storage/` și toate subfolderele: **775** (sau 755 dacă hostingul rulează PHP ca userul tău, cazul obișnuit pe cPanel cu suPHP/LSAPI);
- `bootstrap/cache/`: **775** (sau 755);
- fișierele: **644**. `.env` poate fi **640**.

---

## 6. Inițializează aplicația

### 6a. Cu SSH sau Terminalul din cPanel (cPanel → **Advanced → Terminal**)

```bash
cd ~/tabla                      # sau ~/public_html pentru Varianta B
php -v                          # trebuie să fie 8.4+. Dacă nu, încearcă: /opt/cpanel/ea-php84/root/usr/bin/php
php artisan migrate --force     # creează tabelele
php artisan db:seed --force     # contul admin din .env + 3 echipe de test
php artisan storage:link        # opțional (aplicația nu are upload-uri)
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

Dacă `APP_KEY` e gol în `.env`, rulează și `php artisan key:generate --force`.

### 6b. Fără SSH: ruta de setup protejată

1. În `.env` pune temporar un șir lung și aleator:
   `SETUP_TOKEN=un-sir-foarte-lung-si-aleator-1234567890`
2. Deschide în browser: `https://domeniul-tau.ro/setup/un-sir-foarte-lung-si-aleator-1234567890`
3. Pagina rulează `migrate --force`, `db:seed --force`, `storage:link`, `optimize:clear`, `route:cache` și `view:cache`, apoi afișează rezultatul.
4. **Șterge imediat valoarea `SETUP_TOKEN` din `.env`.** Ruta răspunde din nou 404.

> Ruta de setup nu rulează `config:cache` intenționat, ca ștergerea tokenului să aibă efect imediat.
> Fără cache de config aplicația merge la fel de bine.
>
> Dacă ai rulat totuși `config:cache` și schimbi ulterior `.env`, șterge fișierul `bootstrap/cache/config.php`
> din File Manager, altfel modificările nu se văd.

---

## 7. Verifică

| Adresă                             | Ce vezi                                     |
| ---------------------------------- | ------------------------------------------- |
| `https://domeniul-tau.ro/`         | tabla mare (proiector/TV)                   |
| `https://domeniul-tau.ro/login`    | autentificarea adminului                    |
| `https://domeniul-tau.ro/admin`    | panoul: echipe, linkuri, QR, reset, istoric |
| `https://domeniul-tau.ro/admin/qr` | toate codurile QR, gata de printat          |
| `https://domeniul-tau.ro/up`       | verificare rapidă că Laravel pornește       |

Linkurile echipelor (`/echipa/<token>`) le iei din panoul de admin (butoanele **Link** / **QR**).

---

## Actualizări ulterioare

1. Local: `composer package:cpanel`.
2. Pe server **păstrezi `.env`** și urci/înlocuiești restul fișierelor din arhivă.
3. Rulezi `php artisan migrate --force`, apoi `php artisan optimize:clear` și din nou cache-urile (sau ruta `/setup/...` cu token temporar).

## Probleme frecvente

| Simptom                                                     | Soluție                                                                                                         |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Eroare 500 albă                                             | Verifică `storage/logs/laravel.log`. De obicei e o permisiune la `storage`/`bootstrap/cache` sau `.env` greșit. |
| „Your Composer dependencies require a PHP version >= 8.4.1” | Selectează PHP 8.4+ în **Select PHP Version** (și pentru Terminal: `ea-php84`).                                 |
| Pagini fără stil / JS                                       | Lipsește `public/build` sau `APP_URL` e greșit. Ai urcat arhiva generată de script?                             |
| Linkurile/QR-urile duc la `localhost`                       | `APP_URL` din `.env` e greșit. Corectează-l și rulează `php artisan config:clear`.                              |
| 419 „Page Expired” la login                                 | Cookie de sesiune blocat. Verifică `APP_URL` (http vs https) și `SESSION_SECURE_COOKIE`.                        |
| Telefoanele nu se actualizează                              | Verifică dacă `https://domeniul-tau.ro/api/stare` răspunde cu JSON.                                             |
