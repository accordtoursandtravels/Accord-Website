// Rename legacy local-trip rates without modifying historical bookings or invoices.
export async function migrateLocalSlab(collection) {
  for (const [oldKey, newKey] of [["local12h", "local10h"], ["local12hKm", "local10hKm"]]) {
    await collection.updateMany(
      { [`rates.${oldKey}`]: { $exists: true } },
      [
        { $set: { [`rates.${newKey}`]: { $ifNull: [`$rates.${newKey}`, `$rates.${oldKey}`] } } },
        { $unset: `rates.${oldKey}` },
      ],
    );
  }
}
