const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

// Load MongoDB URI from .env (or .env.local as a fallback).
require('dotenv').config();
if (!process.env.MONGODB_URI) {
  require('dotenv').config({ path: path.resolve(__dirname, '.env.local') });
}

function escapeDotLabel(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, '\\n');
}

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}${mm}${dd}_${hh}${mi}${ss}`;
}

function toId(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && typeof value.toString === 'function') return value.toString();
  return String(value);
}

function userLabel(user) {
  const handle = user.handle ? `@${user.handle}` : null;
  const name = user.name || null;
  if (handle && name && handle !== `@${name}`) return `${name}\\n${handle}`;
  return handle || name || toId(user._id) || 'unknown';
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      'MONGODB_URI manquant. Ajoutez-le dans un fichier .env (voir .env.example).'
    );
  }

  const outputArg = process.argv[2];
  const timestamp = formatTimestamp();
  const defaultName = `graph_${timestamp}.dot`;

  let outputPath;
  if (!outputArg) {
    outputPath = path.resolve(__dirname, defaultName);
  } else {
    const resolved = path.resolve(__dirname, outputArg);
    const parsed = path.parse(resolved);
    // If a directory or a name without extension is passed, place a timestamped file inside it.
    if (!parsed.ext) {
      outputPath = path.join(resolved, defaultName);
    } else {
      outputPath = path.join(parsed.dir, `${parsed.name}_${timestamp}${parsed.ext}`);
    }
  }

  const client = new MongoClient(uri);
  await client.connect();

  try {
    const db = client.db(); // Uses the database from the connection string.
    const users = await db
      .collection('users')
      .find({}, { projection: { _id: 1, handle: 1, name: 1, followingIds: 1 } })
      .toArray();

    const usersById = new Map();
    for (const user of users) {
      const id = toId(user._id);
      if (id) usersById.set(id, user);
    }

    const lines = [];
    lines.push('digraph Social140 {');
    lines.push('  rankdir=LR;');
    lines.push('  graph [labelloc="t", label="Social140 - Graphe des abonnements", fontsize=18];');
    lines.push('  node [shape=box, style="rounded,filled", fillcolor="#f6f8fa", color="#57606a", fontname="Helvetica"];');
    lines.push('  edge [color="#57606a", arrowsize=0.8];');
    lines.push('');

    // Nodes
    for (const user of users) {
      const id = toId(user._id);
      if (!id) continue;
      const label = escapeDotLabel(userLabel(user));
      const url = user.handle ? `https://social140.com/${escapeDotLabel(user.handle)}` : '';
      const attrs = [`label="${label}"`];
      if (url) attrs.push(`URL="${url}"`);
      lines.push(`  "${escapeDotLabel(id)}" [${attrs.join(', ')}];`);
    }

    lines.push('');

    // Edges: follower -> followed (user.followingIds contains followed user IDs)
    const edgeSeen = new Set();
    let edgeCount = 0;
    for (const user of users) {
      const followerId = toId(user._id);
      const followingIds = Array.isArray(user.followingIds) ? user.followingIds : [];
      for (const rawTargetId of followingIds) {
        const followedId = toId(rawTargetId);
        if (!followerId || !followedId) continue;

        // Ensure referenced nodes exist (in case of dangling references).
        if (!usersById.has(followedId)) {
          const label = escapeDotLabel(`id:${followedId}`);
          lines.push(`  "${escapeDotLabel(followedId)}" [label="${label}", fillcolor="#fff8c5"];`);
          usersById.set(followedId, { _id: followedId });
        }

        const edgeKey = `${followerId}->${followedId}`;
        if (edgeSeen.has(edgeKey)) continue;
        edgeSeen.add(edgeKey);
        edgeCount += 1;
        lines.push(`  "${escapeDotLabel(followerId)}" -> "${escapeDotLabel(followedId)}";`);
      }
    }

    lines.push('}');
    lines.push('');

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, lines.join('\n'), 'utf8');

    console.log(`Graphe généré : ${outputPath}`);
    console.log(`Utilisateurs : ${users.length}`);
    console.log(`Abonnements : ${edgeCount}`);
    console.log('');
    const out = path.parse(outputPath);
    const svgPath = path.join(out.dir, `${out.name}.svg`);
    const pngPath = path.join(out.dir, `${out.name}.png`);
    console.log('Pour générer une image avec Graphviz :');
    console.log(`  dot -Tsvg "${outputPath}" -o "${svgPath}"`);
    console.log(`  dot -Tpng "${outputPath}" -o "${pngPath}"`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('Erreur lors de la génération du graphe :');
  console.error(err.message || err);
  process.exit(1);
});
