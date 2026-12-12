<?php
namespace App\Commands;
use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;
class ZetaInstall extends BaseCommand {
 protected $group='Zeta';protected $name='zeta:install';protected $description='Membuat database SQLite dan akun contoh tanpa menimpa data.';
 public function run(array $params){(new \App\Models\ZetaStore())->install();CLI::write('Database Zeta siap. Data lama dipertahankan.','green');}
}
