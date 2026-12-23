// Package media implements S3-compatible direct uploads and object lifecycle operations.
package media

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	v4 "github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
	smithyhttp "github.com/aws/smithy-go/transport/http"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
)

type Options struct {
	Endpoint, PublicBase, Bucket, Region, AccessKey, SecretKey string
	Origins                                                    []string
}

type storage struct {
	client               *s3.Client
	signer               *v4.Signer
	credentials          aws.Credentials
	base, bucket, region string
	origins              []string
}

func New(opts *Options) repo.MediaStorage {
	const timeout = 10 * time.Second

	creds := aws.Credentials{AccessKeyID: opts.AccessKey, SecretAccessKey: opts.SecretKey}
	client := s3.New(s3.Options{
		BaseEndpoint: aws.String(opts.Endpoint), Region: opts.Region, UsePathStyle: true,
		Credentials: aws.CredentialsProviderFunc(func(context.Context) (aws.Credentials, error) { return creds, nil }),
		HTTPClient:  &http.Client{Timeout: timeout},
	})

	return newTraced(&storage{client: client, signer: v4.NewSigner(), credentials: creds, base: opts.PublicBase, bucket: opts.Bucket, region: opts.Region, origins: opts.Origins})
}

func notFound(err error) bool {
	var response *smithyhttp.ResponseError

	return errors.As(err, &response) && response.HTTPStatusCode() == http.StatusNotFound
}

func (s *storage) Initialize(ctx context.Context) error {
	bucket := aws.String(s.bucket)

	_, err := s.client.HeadBucket(ctx, &s3.HeadBucketInput{Bucket: bucket})
	if notFound(err) {
		_, err = s.client.CreateBucket(ctx, &s3.CreateBucketInput{Bucket: bucket})

		if _, ok := errors.AsType[*types.BucketAlreadyOwnedByYou](err); ok {
			err = nil
		}
	}

	if err != nil {
		return fmt.Errorf("MediaStorage - ensure bucket: %w", err)
	}

	if err := s.publicRead(ctx); err != nil {
		return err
	}

	if len(s.origins) == 0 {
		return nil
	}

	const maxAge = 3600

	rule := types.CORSRule{AllowedHeaders: []string{"*"}, AllowedMethods: []string{http.MethodGet, http.MethodPut, http.MethodHead}, AllowedOrigins: s.origins, MaxAgeSeconds: aws.Int32(maxAge)}

	_, err = s.client.PutBucketCors(ctx, &s3.PutBucketCorsInput{Bucket: bucket, CORSConfiguration: &types.CORSConfiguration{CORSRules: []types.CORSRule{rule}}})
	if err != nil {
		return fmt.Errorf("MediaStorage - CORS: %w", err)
	}

	return nil
}

func (s *storage) publicRead(ctx context.Context) error {
	prefix := "arn:aws:s3:::" + s.bucket + "/"
	statement := map[string]any{
		"Sid": "PublicReadAvatarsAndOrganizationLogos", "Effect": "Allow", "Principal": map[string][]string{"AWS": {"*"}},
		"Action":   []string{"s3:GetObject"},
		"Resource": []string{prefix + string(entity.Avatar) + "/*", prefix + string(entity.Logo) + "/*"},
	}

	policy, err := json.Marshal(map[string]any{"Version": "2012-10-17", "Statement": []any{statement}})
	if err != nil {
		return fmt.Errorf("MediaStorage - policy: %w", err)
	}

	_, err = s.client.PutBucketPolicy(ctx, &s3.PutBucketPolicyInput{Bucket: aws.String(s.bucket), Policy: aws.String(string(policy))})
	if err != nil {
		return fmt.Errorf("MediaStorage - public read: %w", err)
	}

	return nil
}

func (s *storage) Presign(ctx context.Context, obj *entity.MediaObject, ttl time.Duration) (*entity.Upload, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, s.base+"/"+obj.Key, http.NoBody)
	if err != nil {
		return nil, fmt.Errorf("MediaStorage - PUT: %w", err)
	}

	// Sign the upstream bucket/key path when PublicBase includes a reverse-proxy prefix.
	prefix := stripBucketPrefix(req.URL, s.bucket, obj.Key)

	// Sign Content-Length but let the browser supply it from the actual Blob.
	req.ContentLength = obj.Size
	req.Header.Set("Content-Type", entity.JPEG)
	req.Header.Set("If-None-Match", "*")
	req.URL.RawQuery = "X-Amz-Expires=" + strconv.FormatInt(int64(ttl/time.Second), 10)
	now := time.Now().UTC().Truncate(time.Second)

	signed, _, err := s.signer.PresignHTTP(ctx, s.credentials, req, "UNSIGNED-PAYLOAD", "s3", s.region, now)
	if err != nil {
		return nil, fmt.Errorf("MediaStorage - sign PUT: %w", err)
	}

	if prefix != "" {
		signed, err = addPathPrefix(signed, prefix)
		if err != nil {
			return nil, fmt.Errorf("MediaStorage - prefix PUT: %w", err)
		}
	}

	return &entity.Upload{Key: obj.Key, URL: signed, Headers: map[string]string{"Content-Type": entity.JPEG, "If-None-Match": "*"}, ExpiresAt: now.Add(ttl)}, nil
}

func stripBucketPrefix(u *url.URL, bucket, key string) string {
	bucketPath := "/" + bucket + "/" + key

	prefix := strings.TrimSuffix(u.Path, bucketPath)
	if prefix == "" || prefix == u.Path {
		return ""
	}

	u.Path = bucketPath

	return prefix
}

func addPathPrefix(raw, prefix string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil {
		return "", err
	}

	u.Path = prefix + u.Path
	if u.RawPath != "" {
		u.RawPath = prefix + u.RawPath
	}

	return u.String(), nil
}

func (s *storage) Matches(ctx context.Context, obj *entity.MediaObject) (bool, error) {
	head, err := s.client.HeadObject(ctx, &s3.HeadObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(obj.Key)})
	if notFound(err) {
		return false, nil
	}

	if err != nil {
		return false, fmt.Errorf("MediaStorage - HEAD: %w", err)
	}

	return aws.ToInt64(head.ContentLength) == obj.Size && strings.EqualFold(aws.ToString(head.ContentType), entity.JPEG), nil
}

// Delete returns failed keys so the queue can retry only those objects.
func (s *storage) Delete(ctx context.Context, keys []string) (map[string]bool, error) {
	objects := make([]types.ObjectIdentifier, len(keys))
	for i, key := range keys {
		objects[i].Key = aws.String(key)
	}

	out, err := s.client.DeleteObjects(ctx, &s3.DeleteObjectsInput{Bucket: aws.String(s.bucket), Delete: &types.Delete{Objects: objects, Quiet: aws.Bool(true)}})
	if err != nil {
		return nil, fmt.Errorf("MediaStorage - DeleteObjects: %w", err)
	}

	failed := make(map[string]bool, len(out.Errors))
	for _, item := range out.Errors {
		failed[aws.ToString(item.Key)] = true
	}

	return failed, nil
}
