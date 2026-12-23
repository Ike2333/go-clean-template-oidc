package media_test

import (
	"net/http"
	"net/url"
	"strconv"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	v4 "github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo/webapi/media"
	"github.com/stretchr/testify/require"
)

func TestPresignWithPathPrefixSignsUpstreamBucketPath(t *testing.T) {
	t.Parallel()

	const (
		origin    = "https://192.168.3.186:5173"
		bucket    = "bms"
		region    = "us-east-1"
		accessKey = "admin"
		secretKey = "password"
		key       = "me/avatar/1/avatar.jpg"
		size      = 512
		ttl       = 5 * time.Minute
	)

	storage := media.New(&media.Options{
		Endpoint:   "http://127.0.0.1:9000",
		PublicBase: origin + "/s3/" + bucket,
		Bucket:     bucket,
		Region:     region,
		AccessKey:  accessKey,
		SecretKey:  secretKey,
	})

	upload, err := storage.Presign(t.Context(), &entity.MediaObject{Key: key, Size: size}, ttl)
	require.NoError(t, err)

	parsed, err := url.Parse(upload.URL)
	require.NoError(t, err)
	require.Equal(t, "https", parsed.Scheme)
	require.Equal(t, "192.168.3.186:5173", parsed.Host)
	require.Equal(t, "/s3/bms/me/avatar/1/avatar.jpg", parsed.Path)

	// Re-sign the stripped upstream path with the exact timestamp embedded in the upload URL.
	signedAt := upload.ExpiresAt.Add(-ttl)
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPut, origin+"/"+bucket+"/"+key, http.NoBody)
	require.NoError(t, err)

	req.ContentLength = size
	req.Header.Set("Content-Type", entity.JPEG)
	req.Header.Set("If-None-Match", "*")
	req.URL.RawQuery = "X-Amz-Expires=" + strconv.FormatInt(int64(ttl/time.Second), 10)

	expectedURL, _, err := v4.NewSigner().PresignHTTP(
		t.Context(),
		aws.Credentials{AccessKeyID: accessKey, SecretAccessKey: secretKey},
		req,
		"UNSIGNED-PAYLOAD",
		"s3",
		region,
		signedAt,
	)
	require.NoError(t, err)

	expected, err := url.Parse(expectedURL)
	require.NoError(t, err)
	require.Equal(t, expected.Query().Get("X-Amz-Signature"), parsed.Query().Get("X-Amz-Signature"))
}

func TestPresignWithoutPathPrefixKeepsPath(t *testing.T) {
	t.Parallel()

	const ttl = 5 * time.Minute

	storage := media.New(&media.Options{
		Endpoint:   "http://127.0.0.1:9000",
		PublicBase: "https://127.0.0.1:5173/bms",
		Bucket:     "bms",
		Region:     "us-east-1",
		AccessKey:  "admin",
		SecretKey:  "password",
	})

	upload, err := storage.Presign(t.Context(), &entity.MediaObject{Key: "me/avatar/1/avatar.jpg", Size: 256}, ttl)
	require.NoError(t, err)

	parsed, err := url.Parse(upload.URL)
	require.NoError(t, err)
	require.Equal(t, "/bms/me/avatar/1/avatar.jpg", parsed.Path)
	require.NotEmpty(t, parsed.Query().Get("X-Amz-Signature"))
}
