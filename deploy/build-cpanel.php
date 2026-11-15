<?php

/**
 * Creează arhiva ZIP gata de urcat pe cPanel.
 *
 * Utilizare (din rădăcina proiectului):
 *     php deploy/build-cpanel.php            # build complet
 *     php deploy/build-cpanel.php --skip-npm # folosește public/build existent
 *
 * Pași:
 *   1. npm run build (asset-uri + rute Wayfinder) -> public/build
 *   2. copiază proiectul într-un folder temporar, fără node_modules, vendor,
 *      .env, teste, baza SQLite locală, loguri și cache-uri
 *   3. composer install --no-dev --optimize-autoloader în copie
 *      (vendor/ e inclus în arhivă: serverul nu are nevoie de Composer)
 *   4. arhivează totul în dist/tabla-de-joc-<data>.zip
 *
 * Proiectul tău local NU este modificat (vendor-ul local rămâne cu pachetele de dev).
 */
$root = dirname(__DIR__);
$args = array_slice($argv, 1);
$skipNpm = in_array('--skip-npm', $args, true);

chdir($root);

function step(string $message): void
{
    fwrite(STDOUT, PHP_EOL."\033[1;36m==> {$message}\033[0m".PHP_EOL);
}

function fail(string $message): never
{
    fwrite(STDERR, PHP_EOL."\033[1;31mEROARE: {$message}\033[0m".PHP_EOL);
    exit(1);
}

function run(string $command, ?string $cwd = null): void
{
    $previous = getcwd();

    if ($cwd !== null) {
        chdir($cwd);
    }

    passthru($command, $code);

    if ($previous !== false) {
        chdir($previous);
    }

    if ($code !== 0) {
        fail("Comanda a eșuat ({$code}): {$command}");
    }
}

function removeDir(string $dir): void
{
    if (! is_dir($dir)) {
        return;
    }

    $items = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST,
    );

    foreach ($items as $item) {
        $item->isDir() && ! $item->isLink() ? rmdir($item->getPathname()) : unlink($item->getPathname());
    }

    rmdir($dir);
}

if (! class_exists(ZipArchive::class)) {
    fail('Extensia PHP „zip” nu este activă.');
}

// 1. Asset-uri ------------------------------------------------------------------
if ($skipNpm) {
    step('Sar peste npm run build (--skip-npm)');
} else {
    step('npm run build');
    run('npm run build');
}

if (! is_file($root.'/public/build/manifest.json')) {
    fail('Lipsește public/build/manifest.json. Rulează „npm run build”.');
}

if (is_file($root.'/public/hot')) {
    // Serverul Vite de dev poate rămâne pornit: public/hot e exclus din arhivă,
    // iar public/build a fost generat separat de „npm run build”.
    echo 'Notă: serverul Vite de dev rulează; public/hot nu intră în arhivă.'.PHP_EOL;
}

// 2. Copie curată ---------------------------------------------------------------
$stamp = date('Ymd-His');
$staging = $root.'/storage/app/cpanel-build-'.$stamp;
$distDir = $root.'/dist';
$zipPath = $distDir.'/tabla-de-joc-'.$stamp.'.zip';

/** Căi excluse (relative la rădăcină, cu „/”). Un director exclude tot conținutul. */
$exclude = [
    '.git', '.github', '.idea', '.vscode', '.fleet', '.zed', '.claude', '.cursor', '.junie',
    '.agents', '.codex', '.kiro', '.amp', '.factory', '.grok', '.pi', '.mcp.json',
    'node_modules', 'vendor', 'dist', 'tests',
    '.env', '.env.backup', '.env.production', '.phpunit.result.cache', '.phpunit.cache',
    'database/database.sqlite', 'database/database.sqlite-shm', 'database/database.sqlite-wal',
    'database/database.sqlite-journal', 'public/hot', 'public/storage',
    'storage/logs', 'storage/framework/cache', 'storage/framework/sessions',
    'storage/framework/views', 'storage/framework/testing', 'storage/app', 'storage/pail',
    'bootstrap/cache', 'phpunit.xml', 'AGENTS.md', 'CLAUDE.md', 'boost.json',
];

/** Directoare care trebuie să existe (goale) pe server. */
$emptyDirs = [
    'storage/logs', 'storage/framework/cache/data', 'storage/framework/sessions',
    'storage/framework/views', 'storage/app/public', 'storage/app/private', 'bootstrap/cache',
];

step('Copiez proiectul în '.str_replace($root.'/', '', $staging));

$isExcluded = function (string $relative) use ($exclude): bool {
    foreach ($exclude as $path) {
        if ($relative === $path || str_starts_with($relative, $path.'/')) {
            return true;
        }
    }

    return false;
};

removeDir($staging);
mkdir($staging, 0775, true);

$iterator = new RecursiveIteratorIterator(
    new RecursiveCallbackFilterIterator(
        new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
        function (SplFileInfo $file) use ($root, $isExcluded): bool {
            $relative = str_replace('\\', '/', substr($file->getPathname(), strlen($root) + 1));

            return ! $isExcluded($relative);
        },
    ),
    RecursiveIteratorIterator::SELF_FIRST,
);

$count = 0;

foreach ($iterator as $file) {
    $relative = str_replace('\\', '/', substr($file->getPathname(), strlen($root) + 1));
    $target = $staging.'/'.$relative;

    if ($file->isDir()) {
        is_dir($target) || mkdir($target, 0775, true);
    } else {
        copy($file->getPathname(), $target);
        $count++;
    }
}

foreach ($emptyDirs as $dir) {
    is_dir($staging.'/'.$dir) || mkdir($staging.'/'.$dir, 0775, true);
    file_put_contents($staging.'/'.$dir.'/.gitignore', "*\n!.gitignore\n");
}

echo "{$count} fișiere copiate.".PHP_EOL;

// 3. Dependențe PHP de producție -------------------------------------------------
step('composer install --no-dev --optimize-autoloader');
run('composer install --no-dev --optimize-autoloader --no-interaction --no-progress --prefer-dist', $staging);

// package:discover rulat de composer a creat cache-ul de pachete fără cele de dev;
// ștergem orice alt cache ca serverul să-l genereze cu .env-ul lui.
foreach (glob($staging.'/bootstrap/cache/*.php') ?: [] as $cached) {
    if (basename($cached) !== 'packages.php' && basename($cached) !== 'services.php') {
        unlink($cached);
    }
}

// 4. Arhivă ----------------------------------------------------------------------
step('Creez arhiva ZIP');

is_dir($distDir) || mkdir($distDir, 0775, true);

$zip = new ZipArchive;

if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
    fail("Nu pot crea {$zipPath}");
}

$files = new RecursiveIteratorIterator(
    new RecursiveDirectoryIterator($staging, FilesystemIterator::SKIP_DOTS),
    RecursiveIteratorIterator::SELF_FIRST,
);

foreach ($files as $file) {
    // Căile din ZIP folosesc mereu „/” (altfel extragerea pe Linux strică structura).
    $relative = str_replace('\\', '/', substr($file->getPathname(), strlen($staging) + 1));

    $file->isDir() ? $zip->addEmptyDir($relative) : $zip->addFile($file->getPathname(), $relative);
}

$zip->close();

removeDir($staging);

$size = number_format(filesize($zipPath) / 1048576, 1);

step('Gata: dist/'.basename($zipPath)." ({$size} MB)");
echo 'Urmează pașii din DEPLOY_CPANEL.md.'.PHP_EOL;
