// Licence switches. ENFORCE is false in release A: licences are read, shown and reported, but nothing is locked,
// refused or made read-only. Release B (Plan 4) flips it, only after the owner says so and Pyunik is activated.
module.exports = {
  ENFORCE: false,
  OFFLINE_DAYS: 30, // no successful check with our server for longer than this: read-only (owner can change)
  WARN_DAYS: 7, // a warning this many days before a term ends or before the offline limit
};
