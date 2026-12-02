# S3 CORS configuration

The browser uploads directly to S3 with a presigned `PUT` and loads images with
presigned `GET` URLs. The bucket therefore needs CORS rules for the app origin.

## Local MinIO

`docker/minio-cors.xml` is applied by the `minio-init` service:

```xml
<CORSConfiguration>
	<CORSRule>
		<AllowedOrigin>http://localhost:3000</AllowedOrigin>
		<AllowedMethod>GET</AllowedMethod>
		<AllowedMethod>PUT</AllowedMethod>
		<AllowedMethod>HEAD</AllowedMethod>
		<AllowedHeader>*</AllowedHeader>
		<ExposeHeader>ETag</ExposeHeader>
		<MaxAgeSeconds>3000</MaxAgeSeconds>
	</CORSRule>
</CORSConfiguration>
```

## Production AWS S3

Do not reuse the development rule, which allows `http://localhost:3000` and
every request header. Save the following as `production-cors.json`, replace the
origin with the exact production app origin, and apply it:

```bash
aws s3api put-bucket-cors \
  --bucket "$S3_BUCKET" \
  --cors-configuration file://production-cors.json
```

```json
{
	"CORSRules": [
		{
			"AllowedOrigins": ["https://YOUR-APP-DOMAIN"],
			"AllowedMethods": ["GET", "PUT", "HEAD"],
			"AllowedHeaders": ["Content-Type"],
			"ExposeHeaders": ["ETag"],
			"MaxAgeSeconds": 3000
		}
	]
}
```

Never use `"AllowedOrigins": ["*"]` or `"AllowedHeaders": ["*"]` in production.
Only the browser upload needs `Content-Type`; the server sets every other
header when it signs the request. If possible, serve the bucket from a different
domain than the app so uploaded files never run with the app's cookies.

Keep the bucket private. Do not add a public bucket policy: uploads and reads are
only allowed through short-lived presigned URLs issued after a server-side
ownership check. `S3_FORCE_PATH_STYLE=false` for AWS S3, `true` for MinIO.
