import mongoose from "mongoose";

/**
 * Connect to MongoDB Atlas.
 *
 * Fails fast with a specific, actionable error message instead of a generic
 * "could not connect" so you know exactly what to fix.
 */
export const connectDB = async () => {
	const uri = process.env.MONGO_URI;

	if (!uri) {
		console.error(
			"❌ MONGO_URI is not set.\n" +
				"   → Add MONGO_URI=... to your .env file at the project root."
		);
		process.exit(1);
	}

	try {
		const conn = await mongoose.connect(uri, {
			serverSelectionTimeoutMS: 10000, // fail in 10s, not 30s+
		});

		console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
		return conn;
	} catch (error) {
		const msg = error?.message || String(error);

		console.error("\n❌ Failed to connect to MongoDB.\n");

		if (msg.includes("IP that isn't whitelisted") || msg.includes("ETIMEDOUT") || msg.includes("timed out")) {
			console.error(
				"   🔒 Your IP address is likely NOT whitelisted in MongoDB Atlas.\n\n" +
					"   How to fix (2 minutes):\n" +
					"     1. Go to https://cloud.mongodb.com and open your project\n" +
					"     2. Left sidebar → \"Network Access\"\n" +
					"     3. Click \"ADD IP ADDRESS\"\n" +
					"     4. Choose \"ALLOW ACCESS FROM ANYWHERE\" (0.0.0.0/0) for development\n" +
					"        — or add your current public IP for better security\n" +
					"     5. Save and wait ~1 minute for the change to propagate\n" +
					"     6. Restart this server\n\n" +
					"   💡 Tip: In Atlas, check Network Access → the \"Current IP\" badge should\n" +
					"      match the IP you're connecting from."
			);
		} else if (msg.includes("ENOTFOUND") || msg.includes("dns") || msg.includes("DNS")) {
			console.error(
				"   🌐 DNS lookup failed for your cluster host.\n\n" +
					"   → Check that the hostname in MONGO_URI matches your cluster\n" +
					"     (Atlas → Connect → Drivers → copy the URI again)."
			);
		} else if (msg.includes("bad auth") || msg.includes("Authentication failed") || msg.includes("auth")) {
			console.error(
				"   🔑 Authentication failed.\n\n" +
					"   → Check MONGO_URI username/password.\n" +
					"   → Atlas → Database Access → make sure the user exists and has\n" +
					"     'Read and write to any database' role."
			);
		} else {
			console.error(`   Raw error: ${msg}`);
		}

		process.exit(1);
	}
};
